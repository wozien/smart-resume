/**
 * 单条模型配置操作接口（/api/me/model-config/[id]）：
 * - PATCH：编辑配置字段，或一键将指定模型设为唯一默认启用（先清空旧默认再启用新默认）。
 * - DELETE：删除指定模型配置；若删除的是当前默认模型，自动顺延最近更新的剩余模型为新默认。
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

type PatchPayload = {
  label?: string
  apiKey?: string
  baseUrl?: string
  modelName?: string
  isDefault?: boolean
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { user, error } = await requireUser()
  if (error) return error
  const { id } = await context.params

  let payload: PatchPayload
  try {
    payload = (await request.json()) as PatchPayload
  } catch {
    return NextResponse.json({ error: '请求格式无效' }, { status: 400 })
  }

  const db = getDb()
  const [existing] = await db
    .select()
    .from(modelConfigs)
    .where(and(eq(modelConfigs.id, id), eq(modelConfigs.userId, user.id)))
    .limit(1)

  if (!existing) {
    return NextResponse.json({ error: '模型配置不存在' }, { status: 404 })
  }

  // 严控默认启用唯一性：不允许将当前默认模型直接关闭为「零默认」，只能切换其它模型或删除
  if (payload.isDefault === false && existing.isDefault) {
    return NextResponse.json(
      { error: '必须保留一个默认启用的模型，请直接切换其它模型为默认或删除此模型' },
      { status: 400 },
    )
  }

  let nextModelName = existing.modelName
  if (payload.modelName !== undefined) {
    const trimmed = payload.modelName.trim()
    if (!trimmed) {
      return NextResponse.json({ error: '模型名必填' }, { status: 400 })
    }
    nextModelName = trimmed
  }

  const nextLabel =
    payload.label !== undefined
      ? payload.label.trim().slice(0, MAX_LABEL_LENGTH)
      : existing.label

  const nextBaseUrl =
    payload.baseUrl !== undefined
      ? payload.baseUrl.trim() || null
      : existing.baseUrl

  const incomingKey = payload.apiKey?.trim()
  const nextApiKeyEncrypted = incomingKey
    ? encryptSecret(incomingKey)
    : existing.apiKeyEncrypted

  const shouldPromoteDefault = payload.isDefault === true && !existing.isDefault
  if (shouldPromoteDefault) {
    await clearUserDefaultModelConfigs(user.id, id)
  }

  await db
    .update(modelConfigs)
    .set({
      label: nextLabel,
      apiKeyEncrypted: nextApiKeyEncrypted,
      baseUrl: nextBaseUrl,
      modelName: nextModelName,
      isDefault: shouldPromoteDefault ? true : existing.isDefault,
      updatedAt: new Date(),
    })
    .where(and(eq(modelConfigs.id, id), eq(modelConfigs.userId, user.id)))

  const updatedRows = await listUserModelConfigs(user.id)
  return NextResponse.json({ ok: true, ...toModelConfigPublic(updatedRows) })
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { user, error } = await requireUser()
  if (error) return error
  const { id } = await context.params

  const db = getDb()
  const [existing] = await db
    .select()
    .from(modelConfigs)
    .where(and(eq(modelConfigs.id, id), eq(modelConfigs.userId, user.id)))
    .limit(1)

  if (!existing) {
    return NextResponse.json({ error: '模型配置不存在' }, { status: 404 })
  }

  await db
    .delete(modelConfigs)
    .where(and(eq(modelConfigs.id, id), eq(modelConfigs.userId, user.id)))

  // 若删除的是当前默认模型，listUserModelConfigs 会自动将最近更新的剩余模型补位设为默认
  const remainingRows = await listUserModelConfigs(user.id)
  const promotedId =
    existing.isDefault && remainingRows.length > 0
      ? (remainingRows.find((row) => row.isDefault)?.id ?? null)
      : null

  return NextResponse.json({
    ok: true,
    promotedId,
    ...toModelConfigPublic(remainingRows),
  })
}
