/**
 * 模型连通性测试接口（POST /api/me/model-config/test）。
 * 允许用户在保存配置前直接用表单当前 Key / BaseURL / 模型名发起极轻量探活请求；
 * 若 apiKey 留空，优先按 configId 读取对应已保存记录的加密密钥，否则回退读取当前默认模型密钥。
 */
import { createOpenAI } from '@ai-sdk/openai'
import { generateText } from 'ai'
import { and, eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { getDb } from '@/db'
import { modelConfigs } from '@/db/schema'
import { decryptSecret } from '@/lib/crypto-secret'
import { loadActiveModelConfig } from '@/lib/load-model-config'
import { requireUser } from '@/lib/require-user'

function formatProbeError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err)
  const lower = raw.toLowerCase()

  if (
    lower.includes('401') ||
    lower.includes('unauthorized') ||
    lower.includes('invalid api key') ||
    lower.includes('incorrect api key')
  ) {
    return 'API Key 无效或无权访问，请核对密钥是否正确'
  }
  if (
    lower.includes('404') ||
    lower.includes('not found') ||
    lower.includes('model_not_found')
  ) {
    return '接口地址或模型名不存在，请检查 BaseURL 与模型名是否匹配'
  }
  if (lower.includes('429') || lower.includes('rate limit') || lower.includes('quota')) {
    return '已触发限流或额度不足，请检查服务商账户余额'
  }
  if (lower.includes('timeout') || lower.includes('aborted')) {
    return '连接超时（15s），请检查接口地址是否可访问'
  }
  return raw || '连接测试失败，请检查参数后重试'
}

export async function POST(request: Request) {
  const { user, error } = await requireUser()
  if (error) return error

  let payload: {
    configId?: string
    apiKey?: string
    baseUrl?: string
    modelName?: string
  }
  try {
    payload = (await request.json()) as typeof payload
  } catch {
    return NextResponse.json({ error: '请求格式无效' }, { status: 400 })
  }

  const modelName = payload.modelName?.trim()
  if (!modelName) {
    return NextResponse.json({ error: '请先填写模型名' }, { status: 400 })
  }

  let apiKey = payload.apiKey?.trim() || ''
  let baseUrl = payload.baseUrl?.trim() || undefined

  if (!apiKey) {
    let existing = null
    if (payload.configId) {
      const db = getDb()
      const [row] = await db
        .select()
        .from(modelConfigs)
        .where(
          and(
            eq(modelConfigs.id, payload.configId),
            eq(modelConfigs.userId, user.id),
          ),
        )
        .limit(1)
      existing = row ?? null
    } else {
      existing = await loadActiveModelConfig(user.id)
    }

    if (!existing) {
      return NextResponse.json({ error: '请先填写 API Key' }, { status: 400 })
    }
    try {
      apiKey = decryptSecret(existing.apiKeyEncrypted)
    } catch {
      return NextResponse.json(
        { error: '已保存的密钥无法解密，请重新输入 API Key' },
        { status: 400 },
      )
    }
    if (!baseUrl && existing.baseUrl) {
      baseUrl = existing.baseUrl
    }
  }

  const startedAt = Date.now()
  try {
    const openai = createOpenAI({
      apiKey,
      baseURL: baseUrl || undefined,
    })

    await generateText({
      model: openai(modelName),
      prompt: 'Reply with OK.',
      maxOutputTokens: 8,
      abortSignal: AbortSignal.timeout(15_000),
    })

    const latencyMs = Date.now() - startedAt
    return NextResponse.json({
      ok: true,
      latencyMs,
      modelName,
    })
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: formatProbeError(err) },
      { status: 502 },
    )
  }
}
