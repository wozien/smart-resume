/**
 * 服务端模型配置读取与默认启用状态维护工具（仅限 Route Handler / 服务端使用）。
 *
 * 约束说明：
 * 1. 单用户可保存多组 BYOK 模型配置，但同一时间严格只有 1 条 is_default = true 的默认启用模型。
 * 2. neon-http 不支持 db.transaction()，切换默认模型时必须先将旧默认置为 false 以释放部分唯一索引，
 *    再将目标记录置为 true；读取时附带自愈兜底，防止异常中断导致「有配置却无默认」状态。
 */
import { and, desc, eq, ne } from 'drizzle-orm'
import { getDb } from '@/db'
import { modelConfigs } from '@/db/schema'
import type { ModelConfigItem, ModelConfigPublic } from '@/lib/types'

export type ModelConfigRow = typeof modelConfigs.$inferSelect

/**
 * 列出用户全部模型配置（默认启用项排在首位，其余按最近更新时间倒序）。
 * 若存在配置但无任何默认项（例如非事务切换中断或历史异常），自动将最近更新的一条修复为默认启用。
 */
export async function listUserModelConfigs(userId: string): Promise<ModelConfigRow[]> {
  const db = getDb()
  const rows = await db
    .select()
    .from(modelConfigs)
    .where(eq(modelConfigs.userId, userId))
    .orderBy(
      desc(modelConfigs.isDefault),
      desc(modelConfigs.updatedAt),
      desc(modelConfigs.createdAt),
    )

  if (rows.length > 0 && !rows.some((row) => row.isDefault)) {
    const fallback = rows[0]!
    await db
      .update(modelConfigs)
      .set({ isDefault: true })
      .where(and(eq(modelConfigs.id, fallback.id), eq(modelConfigs.userId, userId)))
    rows[0] = { ...fallback, isDefault: true }
  }

  return rows
}

/**
 * 读取当前用户唯一默认启用的模型配置，供 AI 对话、JD 诊断与导入清洗调用。
 * 按 isDefault DESC, updatedAt DESC 取首条，并在必要时自愈默认标记。
 */
export async function loadActiveModelConfig(
  userId: string,
): Promise<ModelConfigRow | null> {
  const db = getDb()
  const [row] = await db
    .select()
    .from(modelConfigs)
    .where(eq(modelConfigs.userId, userId))
    .orderBy(
      desc(modelConfigs.isDefault),
      desc(modelConfigs.updatedAt),
      desc(modelConfigs.createdAt),
    )
    .limit(1)

  if (!row) return null

  if (!row.isDefault) {
    await db
      .update(modelConfigs)
      .set({ isDefault: true })
      .where(and(eq(modelConfigs.id, row.id), eq(modelConfigs.userId, userId)))
    return { ...row, isDefault: true }
  }

  return row
}

/**
 * 清除用户现有默认启用标记（可选排除目标 ID），在设置新默认模型前调用，
 * 避免触发 model_configs_user_default_uidx 部分唯一索引冲突。
 */
export async function clearUserDefaultModelConfigs(
  userId: string,
  exceptId?: string,
): Promise<void> {
  const db = getDb()
  const condition = exceptId
    ? and(
        eq(modelConfigs.userId, userId),
        eq(modelConfigs.isDefault, true),
        ne(modelConfigs.id, exceptId),
      )
    : and(eq(modelConfigs.userId, userId), eq(modelConfigs.isDefault, true))

  await db.update(modelConfigs).set({ isDefault: false }).where(condition)
}

/**
 * 将数据库行转换为脱敏后的前端公开结构（绝不下发 apiKeyEncrypted）。
 * 顶层保留 configured / baseUrl / modelName 指向当前默认启用模型，保持对首页与工作台调用方兼容。
 */
export function toModelConfigPublic(rows: ModelConfigRow[]): ModelConfigPublic {
  const active = rows.find((row) => row.isDefault) ?? rows[0] ?? null
  const items: ModelConfigItem[] = rows.map((row) => ({
    id: row.id,
    label: row.label,
    baseUrl: row.baseUrl ?? '',
    modelName: row.modelName,
    isDefault: row.isDefault,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }))

  return {
    configured: Boolean(active),
    activeId: active?.id ?? null,
    baseUrl: active?.baseUrl ?? '',
    modelName: active?.modelName ?? '',
    items,
  }
}
