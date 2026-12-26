/**
 * 目标岗位 JD 匹配度诊断 API（POST /api/resumes/[id]/jd-diagnose）。
 * 基于用户 BYOK 模型对照当前简历正文与目标岗位 JD 输出结构化诊断结果
 * （匹配分、命中/缺失关键词、经历相关性建议与可勾选优化清单）并持久化到 resumes.jd_diagnosis。
 */
import { createOpenAI } from '@ai-sdk/openai'
import { generateText } from 'ai'
import { and, eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { getDb } from '@/db'
import { modelConfigs, resumes } from '@/db/schema'
import { decryptSecret } from '@/lib/crypto-secret'
import { requireUser } from '@/lib/require-user'
import {
  buildJdDiagnosisPrompt,
  MAX_TARGET_JD_LENGTH,
  MIN_TARGET_JD_LENGTH,
  normalizeJdDiagnosis,
  parseJdDiagnosisJson,
} from '@/lib/resume-jd'

export const maxDuration = 60

type Ctx = { params: Promise<{ id: string }> }

export async function POST(request: Request, ctx: Ctx) {
  const { user, error } = await requireUser()
  if (error) return error
  const { id } = await ctx.params

  let payload: { targetJd?: string } = {}
  try {
    const raw = await request.text()
    if (raw.trim()) {
      payload = JSON.parse(raw) as typeof payload
    }
  } catch {
    return NextResponse.json({ error: '请求格式无效' }, { status: 400 })
  }

  const db = getDb()
  const [resume] = await db
    .select()
    .from(resumes)
    .where(and(eq(resumes.id, id), eq(resumes.userId, user.id)))
    .limit(1)
  if (!resume) {
    return NextResponse.json({ error: '简历不存在' }, { status: 404 })
  }

  const targetJd =
    typeof payload.targetJd === 'string'
      ? payload.targetJd.trim().slice(0, MAX_TARGET_JD_LENGTH)
      : resume.targetJd.trim()

  if (targetJd.length < MIN_TARGET_JD_LENGTH) {
    return NextResponse.json(
      { error: `请先填写至少 ${MIN_TARGET_JD_LENGTH} 个字的目标岗位 JD` },
      { status: 400 },
    )
  }

  const workingBody = (
    resume.pendingProposal ? resume.pendingProposal.proposedBody : resume.body
  ).trim()
  if (!workingBody) {
    return NextResponse.json(
      { error: '当前简历正文为空，请先起草或导入简历后再做 JD 匹配度诊断' },
      { status: 400 },
    )
  }

  const [config] = await db
    .select()
    .from(modelConfigs)
    .where(eq(modelConfigs.userId, user.id))
    .limit(1)
  if (!config) {
    return NextResponse.json(
      { error: '请先在设置中配置模型密钥后再执行 JD 诊断' },
      { status: 400 },
    )
  }

  let apiKey: string
  try {
    apiKey = decryptSecret(config.apiKeyEncrypted)
  } catch {
    return NextResponse.json(
      { error: '模型密钥无法解密，请重新保存配置' },
      { status: 400 },
    )
  }

  // 若用户在诊断前编辑了新 JD，先持久化保证数据一致
  if (targetJd !== resume.targetJd) {
    await db
      .update(resumes)
      .set({ targetJd, updatedAt: new Date() })
      .where(eq(resumes.id, id))
  }

  const openai = createOpenAI({
    apiKey,
    baseURL: config.baseUrl || undefined,
  })

  try {
    const { system, prompt } = buildJdDiagnosisPrompt(targetJd, workingBody)
    const result = await generateText({
      model: openai(config.modelName),
      system,
      prompt,
      temperature: 0.2,
    })

    const parsed = parseJdDiagnosisJson(result.text)
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 502 })
    }

    const diagnosis = normalizeJdDiagnosis(parsed.data, {
      targetJd,
      body: workingBody,
    })

    await db
      .update(resumes)
      .set({
        targetJd,
        jdDiagnosis: diagnosis,
        updatedAt: new Date(),
      })
      .where(eq(resumes.id, id))

    return NextResponse.json({ diagnosis, targetJd })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'JD 匹配度诊断失败'
    return NextResponse.json({ error: message }, { status: 502 })
  }
}
