import { createOpenAI } from '@ai-sdk/openai'
import { convertToModelMessages, stepCountIs, streamText, tool, type UIMessage } from 'ai'
import { and, eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getDb } from '@/db'
import { modelConfigs, resumeMessages, resumes } from '@/db/schema'
import { NAMED_SECTIONS } from '@/lib/constants'
import { decryptSecret } from '@/lib/crypto-secret'
import { requireUser } from '@/lib/require-user'
import { computeResumeDiff } from '@/lib/resume-diff'
import { buildSystemPrompt } from '@/lib/resume-prompts'
import {
  PREAMBLE_TARGET,
  replaceSectionInMarkdown,
  replaceSnippetInMarkdown,
  type EditableSectionTarget,
} from '@/lib/resume-sections'
import type { ResumeProposal, ResumeProposalOp } from '@/lib/types'

export const maxDuration = 60

type Ctx = { params: Promise<{ id: string }> }

const SECTION_TARGETS = [PREAMBLE_TARGET, ...NAMED_SECTIONS] as const

function textFromMessage(message: UIMessage) {
  return message.parts
    .map((part) => (part.type === 'text' ? part.text : ''))
    .join('')
    .trim()
}

function summarizeOperations(operations: ResumeProposalOp[]): string {
  if (operations.length === 0) return '更新简历正文'
  const last = operations[operations.length - 1]
  if (operations.length === 1) return last.summary
  return `${operations.length} 处修改：${last.summary}`
}

export async function POST(request: Request, ctx: Ctx) {
  const { user, error } = await requireUser()
  if (error) return error
  const { id } = await ctx.params

  let payload: { messages?: UIMessage[] }
  try {
    payload = (await request.json()) as { messages?: UIMessage[] }
  } catch {
    return NextResponse.json({ error: '请求格式无效' }, { status: 400 })
  }

  const messages = payload.messages ?? []
  if (messages.length === 0) {
    return NextResponse.json({ error: '消息不能为空' }, { status: 400 })
  }

  const db = getDb()
  const [resume] = await db
    .select()
    .from(resumes)
    .where(and(eq(resumes.id, id), eq(resumes.userId, user.id)))
    .limit(1)
  if (!resume) return NextResponse.json({ error: '简历不存在' }, { status: 404 })

  const [config] = await db
    .select()
    .from(modelConfigs)
    .where(eq(modelConfigs.userId, user.id))
    .limit(1)
  if (!config) {
    return NextResponse.json({ error: '请先在个人中心配置模型' }, { status: 400 })
  }

  const last = messages.at(-1)
  if (last?.role === 'user') {
    const content = textFromMessage(last)
    if (content) {
      await db.insert(resumeMessages).values({
        id: crypto.randomUUID(),
        resumeId: id,
        role: 'user',
        content,
        createdAt: new Date(),
      })
    }
  }

  let apiKey: string
  try {
    apiKey = decryptSecret(config.apiKeyEncrypted)
  } catch {
    return NextResponse.json({ error: '模型密钥无法解密，请重新保存配置' }, { status: 400 })
  }

  const openai = createOpenAI({
    apiKey,
    baseURL: config.baseUrl || undefined,
  })

  // Maintain turn-scoped proposal working state, serialized to prevent race conditions
  const baseBody = resume.body
  let workingBody = resume.pendingProposal
    ? resume.pendingProposal.proposedBody
    : resume.body
  const operations: ResumeProposalOp[] = resume.pendingProposal
    ? [...resume.pendingProposal.operations]
    : []
  const turnToolSummaries: string[] = []
  let writeChain = Promise.resolve()

  function enqueueMutation<T>(fn: () => Promise<T>): Promise<T> {
    const next = writeChain.then(fn, fn)
    writeChain = next.then(
      () => undefined,
      () => undefined,
    )
    return next
  }

  async function persistProposal(nextBody: string, op: ResumeProposalOp) {
    workingBody = nextBody
    operations.push(op)
    turnToolSummaries.push(op.summary)

    const diff = computeResumeDiff(baseBody, workingBody)
    if (!diff.hasChanges) {
      await db
        .update(resumes)
        .set({ pendingProposal: null, updatedAt: new Date() })
        .where(eq(resumes.id, id))
      return {
        ok: true as const,
        unchanged: true,
        summary: op.summary,
        hunkCount: 0,
      }
    }

    const proposal: ResumeProposal = {
      id: crypto.randomUUID(),
      baseBody,
      proposedBody: workingBody,
      summary: summarizeOperations(operations),
      operations: [...operations],
      createdAt: new Date().toISOString(),
    }

    await db
      .update(resumes)
      .set({
        pendingProposal: proposal,
        updatedAt: new Date(),
      })
      .where(eq(resumes.id, id))

    return {
      ok: true as const,
      unchanged: false,
      summary: op.summary,
      hunkCount: diff.hunks.length,
      addedLines: diff.addedCount,
      removedLines: diff.removedCount,
    }
  }

  try {
    const result = streamText({
      model: openai(config.modelName),
      system: buildSystemPrompt(resume.body, resume.pendingProposal),
      messages: await convertToModelMessages(messages),
      tools: {
        replaceResumeSnippet: tool({
          description:
            '精确替换简历正文中的一小段原文（如某一条经历或某一句话）。局部微调时最优先使用，不会改动其它内容，会生成待确认的 Diff 变更提案。',
          inputSchema: z.object({
            oldText: z
              .string()
              .min(1)
              .describe('当前工作正文中要替换的精确原文片段（须唯一匹配）'),
            newText: z
              .string()
              .describe('替换后的新文本；传空字符串表示删除该片段'),
            summary: z
              .string()
              .min(1)
              .max(80)
              .describe('一句话总结本次局部微调要点'),
          }),
          execute: ({ oldText, newText, summary }) =>
            enqueueMutation(async () => {
              const patched = replaceSnippetInMarkdown(workingBody, oldText, newText)
              if (!patched.ok) {
                return { ok: false as const, error: patched.error }
              }
              return persistProposal(patched.body, {
                tool: 'replaceResumeSnippet',
                summary: summary.trim() || '局部微调正文',
              })
            }),
        }),
        updateSection: tool({
          description:
            '仅更新简历中的某一个具名章节或文首（姓名与联系方式），完整保留其余所有章节不变。重写或新增单个章节时优先使用，会生成待确认的 Diff 变更提案。',
          inputSchema: z.object({
            section: z
              .enum(SECTION_TARGETS)
              .describe('要更新的章节名；修改姓名和联系方式请传 "文首"'),
            content: z
              .string()
              .describe('该章节的新 Markdown 内容，不要重复包含 "## 章节名" 标题行'),
            summary: z
              .string()
              .min(1)
              .max(80)
              .describe('一句话总结本次对该章节的修改要点'),
          }),
          execute: ({ section, content, summary }) =>
            enqueueMutation(async () => {
              const nextBody = replaceSectionInMarkdown(
                workingBody,
                section as EditableSectionTarget,
                content,
              )
              return persistProposal(nextBody, {
                tool: 'updateSection',
                target: section,
                summary: summary.trim() || `更新「${section}」`,
              })
            }),
        }),
        writeResumeBody: tool({
          description:
            '提交完整的简历 Markdown 正文提案。仅用于创建模式首次生成完整简历，或跨多个章节整体重构时；会生成待用户确认的 Diff 变更提案。',
          inputSchema: z.object({
            markdown: z.string().describe('完整 Markdown 简历正文'),
            summary: z
              .string()
              .max(80)
              .optional()
              .describe('一句话总结本次生成或重构的核心变化'),
          }),
          execute: ({ markdown, summary }) =>
            enqueueMutation(async () => {
              const label =
                summary?.trim() ||
                (baseBody.trim().length === 0
                  ? '首次生成完整简历初稿'
                  : '整体重构简历正文')
              return persistProposal(markdown, {
                tool: 'writeResumeBody',
                summary: label,
              })
            }),
        }),
        updateResumeTitle: tool({
          description:
            '更新简历在列表和顶栏中的标题（如首次生成简历后改为「姓名 - 目标岗位」）。',
          inputSchema: z.object({
            title: z.string().min(1).max(60).describe('简洁清晰的简历标题'),
          }),
          execute: ({ title }) =>
            enqueueMutation(async () => {
              const nextTitle = title.trim()
              if (!nextTitle) {
                return { ok: false as const, error: '标题不能为空' }
              }
              await db
                .update(resumes)
                .set({ title: nextTitle, updatedAt: new Date() })
                .where(eq(resumes.id, id))
              turnToolSummaries.push(`更新标题为「${nextTitle}」`)
              return { ok: true as const, title: nextTitle }
            }),
        }),
      },
      stopWhen: stepCountIs(6),
      onFinish: async ({ text }) => {
        const fallback =
          turnToolSummaries.length > 0
            ? `已提交变更提案（${turnToolSummaries[turnToolSummaries.length - 1]}），请在右侧查看变更对比并确认采纳。`
            : '已完成本次回复。'
        const content = text.trim() || fallback
        await db.insert(resumeMessages).values({
          id: crypto.randomUUID(),
          resumeId: id,
          role: 'assistant',
          content,
          createdAt: new Date(),
        })
      },
    })

    return result.toUIMessageStreamResponse()
  } catch (err) {
    const message = err instanceof Error ? err.message : '模型调用失败'
    return NextResponse.json({ error: message }, { status: 502 })
  }
}
