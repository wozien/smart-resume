/**
 * 用户模型配置集合接口（/api/me/model-config）：
 * - GET：返回用户全部模型配置列表与当前唯一默认启用模型信息（密钥脱敏）。
 * - POST：新增一条模型配置；若为首条配置或显式指定 isDefault=true，则自动切换为唯一默认启用。
 * - PUT：兼容单模型保存入口（可更新指定 id 或当前默认模型，不存在时自动创建并设为默认）。
 */
import { and, eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { getDb } from '@/db'
import { modelConfigs } from '@/db/schema'
import { encryptSecret } from '@/lib/crypto-secret'
import {
  clearUserDefaultModelConfigs,
  listUserModelConfigs,
  toModelConfigPublic,
} from '@/lib/load-model-config'
import { requireUser } from '@/lib/require-user'

const MAX_LABEL_LENGTH = 40

type UpsertPayload = {
  id?: string
  label?: string
  apiKey?: string
  baseUrl?: string
  modelName?: string
  isDefault?: boolean
}

function normalizeLabel(raw: string | undefined): string {
  return (raw ?? '').trim().slice(0, MAX_LABEL_LENGTH)
}

export async function GET() {
  const { user, error } = await requireUser()
  if (error) return error

  const rows = await listUserModelConfigs(user.id)
  return NextResponse.json(toModelConfigPublic(rows))
}

export async function POST(request: Request) {
  const { user, error } = await requireUser()
  if (error) return error

  let payload: UpsertPayload
  try {
    payload = (await request.json()) as UpsertPayload
  } catch {
    return NextResponse.json({ error: '请求格式无效' }, { status: 400 })
  }

  const modelName = payload.modelName?.trim()
  if (!modelName) {
    return NextResponse.json({ error: '模型名必填' }, { status: 400 })
  }
  const incomingKey = payload.apiKey?.trim()
  if (!incomingKey) {
    return NextResponse.json({ error: 'API Key 必填' }, { status: 400 })
  }

  const baseUrl = payload.baseUrl?.trim() || null
  const label = normalizeLabel(payload.label)
  const existing = await listUserModelConfigs(user.id)
  // 首条模型配置强制默认启用；已有配置时按用户勾选决定是否立即切换为默认
  const shouldBeDefault = existing.length === 0 || payload.isDefault === true

  if (shouldBeDefault && existing.length > 0) {
    await clearUserDefaultModelConfigs(user.id)
  }

  const db = getDb()
  const now = new Date()
  const id = crypto.randomUUID()
  await db.insert(modelConfigs).values({
    id,
    userId: user.id,
    label,
    apiKeyEncrypted: encryptSecret(incomingKey),
    baseUrl,
    modelName,
    isDefault: shouldBeDefault,
    createdAt: now,
    updatedAt: now,
  })

  const updatedRows = await listUserModelConfigs(user.id)
  return NextResponse.json(
    { ok: true, id, ...toModelConfigPublic(updatedRows) },
    { status: 201 },
  )
}

export async function PUT(request: Request) {
  const { user, error } = await requireUser()
  if (error) return error

  let payload: UpsertPayload
  try {
    payload = (await request.json()) as UpsertPayload
  } catch {
    return NextResponse.json({ error: '请求格式无效' }, { status: 400 })
  }

  const modelName = payload.modelName?.trim()
  if (!modelName) {
    return NextResponse.json({ error: '模型名必填' }, { status: 400 })
  }
  const baseUrl = payload.baseUrl?.trim() || null
  const incomingKey = payload.apiKey?.trim()
  const hasLabel = payload.label !== undefined

  const existingRows = await listUserModelConfigs(user.id)
  const target = payload.id
    ? existingRows.find((row) => row.id === payload.id)
    : (existingRows.find((row) => row.isDefault) ?? existingRows[0])

  if (payload.id && !target) {
    return NextResponse.json({ error: '模型配置不存在' }, { status: 404 })
  }

  if (!incomingKey && !target) {
    return NextResponse.json({ error: 'API Key 必填' }, { status: 400 })
  }

  const db = getDb()
  const now = new Date()

  if (target) {
    const apiKeyEncrypted = incomingKey
      ? encryptSecret(incomingKey)
      : target.apiKeyEncrypted
    const shouldSwitchDefault = payload.isDefault === true && !target.isDefault

    if (shouldSwitchDefault) {
      await clearUserDefaultModelConfigs(user.id, target.id)
    }

    await db
      .update(modelConfigs)
      .set({
        label: hasLabel ? normalizeLabel(payload.label) : target.label,
        apiKeyEncrypted,
        baseUrl,
        modelName,
        isDefault: shouldSwitchDefault ? true : target.isDefault,
        updatedAt: now,
      })
      .where(and(eq(modelConfigs.id, target.id), eq(modelConfigs.userId, user.id)))
  } else {
    await db.insert(modelConfigs).values({
      id: crypto.randomUUID(),
      userId: user.id,
      label: normalizeLabel(payload.label),
      apiKeyEncrypted: encryptSecret(incomingKey!),
      baseUrl,
      modelName,
      isDefault: true,
      createdAt: now,
      updatedAt: now,
    })
  }

  const updatedRows = await listUserModelConfigs(user.id)
  return NextResponse.json({ ok: true, ...toModelConfigPublic(updatedRows) })
}
