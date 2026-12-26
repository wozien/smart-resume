import { createOpenAI } from '@ai-sdk/openai'
import { convertToModelMessages, stepCountIs, streamText, tool, type UIMessage } from 'ai'
import { and, desc, eq, gt, gte } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getDb } from '@/db'
import { resumeMessages, resumes } from '@/db/schema'
import { NAMED_SECTIONS } from '@/lib/constants'
import { decryptSecret } from '@/lib/crypto-secret'
import { loadActiveModelConfig } from '@/lib/load-model-config'
import { loadUserResumeOverview } from '@/lib/load-resume-overview'
import { requireUser } from '@/lib/require-user'
import { computeResumeDiff } from '@/lib/resume-diff'
import { jdDiagnosisModelSchema, normalizeJdDiagnosis } from '@/lib/resume-jd'
import {
  OVERVIEW_REF_MARKER,
  OVERVIEW_SECTION_KEYS,
  pickOverviewSections,
  summarizeOverview,
} from '@/lib/resume-overview'
import { buildSystemPrompt } from '@/lib/resume-prompts'
import {
  PREAMBLE_TARGET,
  replaceSectionInMarkdown,
  replaceSnippetInMarkdown,
  type EditableSectionTarget,
} from '@/lib/resume-sections'
import {
  deriveResumeTitleFromBody,
  isPlaceholderResumeTitle,
} from '@/lib/resume-title'
import type {
  InterviewProgress,
  PersistedResumeToolPart,
  ResumeProposal,
  ResumeProposalOp,
} from '@/lib/types'

export const maxDuration = 60

type Ctx = { params: Promise<{ id: string }> }

const SECTION_TARGETS = [PREAMBLE_TARGET, ...NAMED_SECTIONS] as const
const OVERVIEW_SECTION_FILTERS = ['all', ...OVERVIEW_SECTION_KEYS] as const
const INTERVIEW_STATUS_VALUES = ['pending', 'partial', 'done', 'skipped'] as const

function textFromMessage(message: UIMessage) {
  return message.parts
    .map((part) => (part.type === 'text' ? part.text : ''))
    .join('')
    .trim()
}

/**
 * Strips incomplete tool parts (e.g. from an aborted stream) so provider APIs
 * never fail with orphaned tool calls on subsequent turns.
 */
function sanitizeMessagesForModel(messages: UIMessage[]): UIMessage[] {
  const cleaned: UIMessage[] = []
  for (const msg of messages) {
    const validParts = msg.parts.filter((part) => {
      if (part.type === 'text') return true
      const candidate = part as { type?: string; state?: string }
      if (typeof candidate.type === 'string' && candidate.type.startsWith('tool-')) {
        return (
          candidate.state === 'output-available' ||
          candidate.state === 'output-error'
        )
      }
      return true
    })
    if (validParts.length === 0) continue
    cleaned.push({ ...msg, parts: validParts })
  }
  return cleaned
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

  let payload: {
    messages?: UIMessage[]
    trigger?: 'submit-message' | 'regenerate-message'
    messageId?: string
    replaceFromMessageId?: string
    includeOverview?: boolean
  }
  try {
    payload = (await request.json()) as typeof payload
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

  const config = await loadActiveModelConfig(user.id)
  if (!config) {
    return NextResponse.json({ error: '请先在个人中心配置模型' }, { status: 400 })
  }

  let apiKey: string
  try {
    apiKey = decryptSecret(config.apiKeyEncrypted)
  } catch {
    return NextResponse.json({ error: '模型密钥无法解密，请重新保存配置' }, { status: 400 })
  }

  const lastMessage = messages.at(-1)
  const pendingUserMessage =
    lastMessage?.role === 'user'
      ? {
          id: lastMessage.id || crypto.randomUUID(),
          content: textFromMessage(lastMessage),
        }
      : null

  const openai = createOpenAI({
    apiKey,
    baseURL: config.baseUrl || undefined,
  })

  // Maintain turn-scoped proposal working state, serialized to prevent race conditions
  const baseBody = resume.body
  let workingBody = resume.pendingProposal
    ? resume.pendingProposal.proposedBody
    : resume.body
  const isCreateMode = workingBody.trim().length === 0
  const operations: ResumeProposalOp[] = resume.pendingProposal
    ? [...resume.pendingProposal.operations]
    : []
  const turnToolSummaries: string[] = []
  const recordedToolParts: PersistedResumeToolPart[] = []
  let streamedText = ''
  let turnPersisted = false
  let writeChain = Promise.resolve()
  let latestTargetRole: string | undefined
  let wroteDraftThisTurn = false
  let titleUpdatedThisTurn = false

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

    const proposalId = crypto.randomUUID()
    const proposal: ResumeProposal = {
      id: proposalId,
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
      proposalId,
    }
  }

  async function persistTurnMessages(finalText: string, aborted: boolean) {
    if (turnPersisted) return
    const trimmedText = finalText.trim()
    if (aborted && !trimmedText && recordedToolParts.length === 0) {
      // Aborted before any visible output or tool execution: leave DB clean
      turnPersisted = true
      return
    }
    turnPersisted = true

    // Wait for any in-flight tool DB mutation to finish first
    await writeChain

    // Deterministic auto-naming fallback when a first draft was written on a placeholder title
    if (
      !aborted &&
      wroteDraftThisTurn &&
      !titleUpdatedThisTurn &&
      isPlaceholderResumeTitle(resume.title)
    ) {
      const autoTitle = deriveResumeTitleFromBody(workingBody, latestTargetRole)
      if (autoTitle) {
        await db
          .update(resumes)
          .set({ title: autoTitle, updatedAt: new Date() })
          .where(eq(resumes.id, id))
        titleUpdatedThisTurn = true
        recordedToolParts.push({
          type: 'tool-updateResumeTitle',
          toolCallId: `auto-title-${crypto.randomUUID().slice(0, 8)}`,
          state: 'output-available',
          input: { title: autoTitle },
          output: { ok: true, title: autoTitle },
        })
      }
    }

    const now = new Date()

    // 1. Truncate replaced / regenerated messages cleanly
    if (payload.replaceFromMessageId) {
      const [target] = await db
        .select({ createdAt: resumeMessages.createdAt })
        .from(resumeMessages)
        .where(
          and(
            eq(resumeMessages.id, payload.replaceFromMessageId),
            eq(resumeMessages.resumeId, id),
          ),
        )
        .limit(1)
      if (target) {
        await db
          .delete(resumeMessages)
          .where(
            and(
              eq(resumeMessages.resumeId, id),
              gte(resumeMessages.createdAt, target.createdAt),
            ),
          )
      }
    } else if (payload.trigger === 'regenerate-message') {
      let truncated = false
      if (payload.messageId) {
        const [target] = await db
          .select({ createdAt: resumeMessages.createdAt })
          .from(resumeMessages)
          .where(
            and(
              eq(resumeMessages.id, payload.messageId),
              eq(resumeMessages.resumeId, id),
            ),
          )
          .limit(1)
        if (target) {
          await db
            .delete(resumeMessages)
            .where(
              and(
                eq(resumeMessages.resumeId, id),
                gte(resumeMessages.createdAt, target.createdAt),
              ),
            )
          truncated = true
        }
      }
      if (!truncated && pendingUserMessage) {
        const [userRow] = await db
          .select({ createdAt: resumeMessages.createdAt })
          .from(resumeMessages)
          .where(
            and(
              eq(resumeMessages.id, pendingUserMessage.id),
              eq(resumeMessages.resumeId, id),
            ),
          )
          .limit(1)
        if (userRow) {
          await db
            .delete(resumeMessages)
            .where(
              and(
                eq(resumeMessages.resumeId, id),
                gt(resumeMessages.createdAt, userRow.createdAt),
              ),
            )
          truncated = true
        }
      }
      if (!truncated) {
        const [latestRow] = await db
          .select({ id: resumeMessages.id, role: resumeMessages.role })
          .from(resumeMessages)
          .where(eq(resumeMessages.resumeId, id))
          .orderBy(desc(resumeMessages.createdAt))
          .limit(1)
        if (latestRow?.role === 'assistant') {
          await db.delete(resumeMessages).where(eq(resumeMessages.id, latestRow.id))
        }
      }
    }

    // 2. Persist user message once (avoids duplicates on retry/regenerate)
    if (pendingUserMessage?.content) {
      const [existingUser] = await db
        .select({ id: resumeMessages.id })
        .from(resumeMessages)
        .where(
          and(
            eq(resumeMessages.id, pendingUserMessage.id),
            eq(resumeMessages.resumeId, id),
          ),
        )
        .limit(1)
      if (!existingUser) {
        await db.insert(resumeMessages).values({
          id: pendingUserMessage.id,
          resumeId: id,
          role: 'user',
          content: pendingUserMessage.content,
          parts: null,
          createdAt: new Date(now.getTime() - 10),
        })
      }
    }

    // 3. Persist assistant message + structured tool cards
    const fallback = aborted
      ? '已中止本次生成。'
      : turnToolSummaries.length > 0
        ? `已提交变更提案（${turnToolSummaries[turnToolSummaries.length - 1]}），请在右侧查看变更对比并确认采纳。`
        : '已完成本次回复。'

    await db.insert(resumeMessages).values({
      id: crypto.randomUUID(),
      resumeId: id,
      role: 'assistant',
      content: trimmedText || fallback,
      parts: recordedToolParts.length > 0 ? [...recordedToolParts] : null,
      createdAt: now,
    })
  }

  try {
    const sanitizedMessages = sanitizeMessagesForModel(messages)
    const overviewReferenced =
      Boolean(payload.includeOverview) ||
      Boolean(pendingUserMessage?.content.includes(OVERVIEW_REF_MARKER))

    const result = streamText({
      model: openai(config.modelName),
      system: buildSystemPrompt(resume.body, resume.pendingProposal, {
        overviewReferenced,
        currentTitle: resume.title,
        targetJd: resume.targetJd,
        jdDiagnosis: resume.jdDiagnosis,
      }),
      messages: await convertToModelMessages(sanitizedMessages),
      abortSignal: request.signal,
      tools: {
        ...(isCreateMode
          ? {
              updateInterviewProgress: tool({
                description:
                  '在创建模式下同步简历各维度的最新收集进度，供界面顶栏实时可视化展示。每轮采访提问或出稿前调用一次，无需向用户解释本工具调用。',
                inputSchema: z.object({
                  targetRole: z
                    .string()
                    .max(40)
                    .optional()
                    .describe('用户已明确的目标岗位名称，如“高级前端工程师”'),
                  basics: z
                    .enum(INTERVIEW_STATUS_VALUES)
                    .describe('基本信息（姓名、联系方式、城市等）收集状态'),
                  experience: z
                    .enum(INTERVIEW_STATUS_VALUES)
                    .describe('工作/实习与项目经历收集状态'),
                  experienceDetail: z
                    .string()
                    .max(24)
                    .optional()
                    .describe('工作/项目经历的简洁进度说明，如“1/2”或“已收集 2 段”'),
                  education: z
                    .enum(INTERVIEW_STATUS_VALUES)
                    .describe('教育背景收集状态'),
                  skills: z
                    .enum(INTERVIEW_STATUS_VALUES)
                    .describe('核心技能收集状态'),
                  currentFocus: z
                    .string()
                    .max(30)
                    .optional()
                    .describe('本轮正在聚焦收集的维度名称'),
                }),
                execute: async (input, { toolCallId }) => {
                  const progress: InterviewProgress = {
                    targetRole: input.targetRole?.trim() || undefined,
                    basics: input.basics,
                    experience: input.experience,
                    experienceDetail: input.experienceDetail?.trim() || undefined,
                    education: input.education,
                    skills: input.skills,
                    currentFocus: input.currentFocus?.trim() || undefined,
                  }
                  if (progress.targetRole) {
                    latestTargetRole = progress.targetRole
                  }
                  recordedToolParts.push({
                    type: 'tool-updateInterviewProgress',
                    toolCallId,
                    state: 'output-available',
                    output: { ok: true, progress },
                  })
                  return { ok: true as const, progress }
                },
              }),
            }
          : {}),
        readUserOverview: tool({
          description:
            '只读检索用户在个人中心维护的结构化「简历概况」（基本信息、工作经历、项目经历、教育经历、技能、个人总结）。仅在用户主动提及参考/补充概况内容，或显式引用「@简历概况」时按需调用；不会修改任何数据。',
          inputSchema: z.object({
            sections: z
              .array(z.enum(OVERVIEW_SECTION_FILTERS))
              .optional()
              .describe(
                '按需指定要读取的概况模块（basics / summary / work / projects / education / skills 或 all）；不传默认读取全部。',
              ),
            purpose: z
              .string()
              .max(80)
              .optional()
              .describe('一句话说明本次读取目的，例如“筛选与后端相关的项目经历”'),
          }),
          execute: async ({ sections, purpose }, { toolCallId }) => {
            const cleanPurpose = purpose?.trim() || undefined
            const overview = await loadUserResumeOverview(user.id)
            const stats = summarizeOverview(overview)

            if (!stats.hasContent) {
              recordedToolParts.push({
                type: 'tool-readUserOverview',
                toolCallId,
                state: 'output-available',
                input: { purpose: cleanPurpose, sections },
                output: {
                  ok: true,
                  empty: true,
                  filledSections: [],
                  summary: '个人中心「简历概况」暂无已填写内容',
                },
              })
              return {
                ok: true as const,
                empty: true,
                message:
                  '用户在个人中心尚未填写「简历概况」。请友好说明，并改为直接在对话中向用户收集信息。',
              }
            }

            const { selected, includedLabels } = pickOverviewSections(
              overview,
              sections,
            )
            const hasSelected = includedLabels.length > 0
            const summaryText = hasSelected
              ? includedLabels.join(' · ')
              : `所选模块暂无内容（概况已有：${stats.brief}）`

            recordedToolParts.push({
              type: 'tool-readUserOverview',
              toolCallId,
              state: 'output-available',
              input: { purpose: cleanPurpose, sections },
              output: {
                ok: true,
                empty: !hasSelected,
                filledSections: hasSelected
                  ? includedLabels
                  : stats.filledSections,
                summary: summaryText,
              },
            })

            return {
              ok: true as const,
              empty: !hasSelected,
              summary: summaryText,
              filledSections: stats.filledSections,
              overview: selected,
            }
          },
        }),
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
          execute: ({ oldText, newText, summary }, { toolCallId }) =>
            enqueueMutation(async () => {
              const cleanSummary = summary.trim() || '局部微调正文'
              const patched = replaceSnippetInMarkdown(workingBody, oldText, newText)
              if (!patched.ok) {
                const output = { ok: false as const, error: patched.error }
                recordedToolParts.push({
                  type: 'tool-replaceResumeSnippet',
                  toolCallId,
                  state: 'output-available',
                  input: { summary: cleanSummary },
                  output,
                })
                return output
              }
              const output = await persistProposal(patched.body, {
                tool: 'replaceResumeSnippet',
                summary: cleanSummary,
              })
              recordedToolParts.push({
                type: 'tool-replaceResumeSnippet',
                toolCallId,
                state: 'output-available',
                input: { summary: cleanSummary },
                output,
              })
              return output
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
          execute: ({ section, content, summary }, { toolCallId }) =>
            enqueueMutation(async () => {
              const cleanSummary = summary.trim() || `更新「${section}」`
              const nextBody = replaceSectionInMarkdown(
                workingBody,
                section as EditableSectionTarget,
                content,
              )
              const output = await persistProposal(nextBody, {
                tool: 'updateSection',
                target: section,
                summary: cleanSummary,
              })
              recordedToolParts.push({
                type: 'tool-updateSection',
                toolCallId,
                state: 'output-available',
                input: { section, summary: cleanSummary },
                output,
              })
              return output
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
          execute: ({ markdown, summary }, { toolCallId }) =>
            enqueueMutation(async () => {
              wroteDraftThisTurn = true
              const label =
                summary?.trim() ||
                (baseBody.trim().length === 0
                  ? '首次生成完整简历初稿'
                  : '整体重构简历正文')
              const output = await persistProposal(markdown, {
                tool: 'writeResumeBody',
                summary: label,
              })
              recordedToolParts.push({
                type: 'tool-writeResumeBody',
                toolCallId,
                state: 'output-available',
                input: { summary: label },
                output,
              })
              return output
            }),
        }),
        saveJdDiagnosis: tool({
          description:
            '保存并展示当前简历与目标岗位 JD 的结构化匹配度诊断卡片（含 0-100 匹配分、命中/缺失关键词、经历相关性建议与可勾选优化清单）。当用户要求做 JD 匹配度诊断或分析缺口时调用。',
          inputSchema: jdDiagnosisModelSchema,
          execute: (input, { toolCallId }) =>
            enqueueMutation(async () => {
              const effectiveJd = resume.targetJd.trim()
              if (!effectiveJd) {
                const output = {
                  ok: false as const,
                  error: '当前简历尚未绑定目标岗位 JD，请先在右上角「目标 JD」面板粘贴保存后再诊断',
                }
                recordedToolParts.push({
                  type: 'tool-saveJdDiagnosis',
                  toolCallId,
                  state: 'output-available',
                  input: { summary: input.summary },
                  output,
                })
                return output
              }
              if (!workingBody.trim()) {
                const output = {
                  ok: false as const,
                  error: '当前简历正文为空，请先起草或导入简历后再做匹配度诊断',
                }
                recordedToolParts.push({
                  type: 'tool-saveJdDiagnosis',
                  toolCallId,
                  state: 'output-available',
                  input: { summary: input.summary },
                  output,
                })
                return output
              }

              const diagnosis = normalizeJdDiagnosis(input, {
                targetJd: effectiveJd,
                body: workingBody,
              })
              await db
                .update(resumes)
                .set({ jdDiagnosis: diagnosis, updatedAt: new Date() })
                .where(eq(resumes.id, id))

              turnToolSummaries.push(`生成 JD 匹配度诊断（${diagnosis.score} 分）`)
              const output = {
                ok: true as const,
                summary: diagnosis.summary,
                diagnosis,
              }
              recordedToolParts.push({
                type: 'tool-saveJdDiagnosis',
                toolCallId,
                state: 'output-available',
                input: { summary: diagnosis.summary },
                output,
              })
              return output
            }),
        }),
        updateResumeTitle: tool({
          description:
            '更新简历在列表和顶栏中的标题（如首次生成简历后改为「姓名 - 目标岗位」）。',
          inputSchema: z.object({
            title: z.string().min(1).max(60).describe('简洁清晰的简历标题'),
          }),
          execute: ({ title }, { toolCallId }) =>
            enqueueMutation(async () => {
              const nextTitle = title.trim()
              if (!nextTitle) {
                const output = { ok: false as const, error: '标题不能为空' }
                recordedToolParts.push({
                  type: 'tool-updateResumeTitle',
                  toolCallId,
                  state: 'output-available',
                  input: { title },
                  output,
                })
                return output
              }
              await db
                .update(resumes)
                .set({ title: nextTitle, updatedAt: new Date() })
                .where(eq(resumes.id, id))
              titleUpdatedThisTurn = true
              turnToolSummaries.push(`更新标题为「${nextTitle}」`)
              const output = { ok: true as const, title: nextTitle }
              recordedToolParts.push({
                type: 'tool-updateResumeTitle',
                toolCallId,
                state: 'output-available',
                input: { title: nextTitle },
                output,
              })
              return output
            }),
        }),
      },
      stopWhen: stepCountIs(6),
      onChunk: ({ chunk }) => {
        if (chunk.type === 'text-delta') {
          streamedText += chunk.text
        }
      },
      onAbort: async () => {
        await persistTurnMessages(streamedText, true)
      },
      onFinish: async ({ text }) => {
        await persistTurnMessages(text || streamedText, false)
      },
    })

    return result.toUIMessageStreamResponse()
  } catch (err) {
    const message = err instanceof Error ? err.message : '模型调用失败'
    return NextResponse.json({ error: message }, { status: 502 })
  }
}

/**
 * 清空指定简历的历史对话记录，但完整保留简历正文、目标 JD、待审提案与修订历史，
 * 方便用户清理过长上下文后开启新一轮独立润色。
 */
export async function DELETE(_request: Request, ctx: Ctx) {
  const { user, error } = await requireUser()
  if (error) return error
  const { id } = await ctx.params

  const db = getDb()
  const [resume] = await db
    .select({ id: resumes.id })
    .from(resumes)
    .where(and(eq(resumes.id, id), eq(resumes.userId, user.id)))
    .limit(1)
  if (!resume) return NextResponse.json({ error: '简历不存在' }, { status: 404 })

  await db.delete(resumeMessages).where(eq(resumeMessages.resumeId, id))
  return NextResponse.json({ ok: true })
}
