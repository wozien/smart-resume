/**
 * 服务端修订历史（resume_revisions）管理辅助函数。
 * 负责旧版单字段 `previousBody` 的平滑迁移与变更前的自动快照备份。
 */
import { count, desc, eq } from 'drizzle-orm'
import { getDb } from '@/db'
import { resumeRevisions } from '@/db/schema'
import type { ResumeRevision, ResumeRevisionSource } from '@/lib/types'

export function toRevisionDto(row: typeof resumeRevisions.$inferSelect): ResumeRevision {
  return {
    id: row.id,
    summary: row.summary,
    source: row.source,
    body: row.body,
    charCount: row.body.length,
    createdAt: row.createdAt.toISOString(),
  }
}

export async function getRevisionCount(resumeId: string): Promise<number> {
  const db = getDb()
  const [row] = await db
    .select({ value: count() })
    .from(resumeRevisions)
    .where(eq(resumeRevisions.resumeId, resumeId))
  return Number(row?.value ?? 0)
}

export async function getLatestRevision(resumeId: string) {
  const db = getDb()
  const [latest] = await db
    .select()
    .from(resumeRevisions)
    .where(eq(resumeRevisions.resumeId, resumeId))
    .orderBy(desc(resumeRevisions.createdAt))
    .limit(1)
  return latest ?? null
}

/**
 * 兼容旧数据：首次读取或修改修订历史时，若表中尚无记录但存在旧版 `previousBody`，
 * 自动补种为两条初始修订记录，避免历史内容在升级后丢失。
 */
export async function ensureLegacyRevisionsSeeded(resume: {
  id: string
  body: string
  previousBody: string | null
  createdAt: Date
  updatedAt: Date
}) {
  const existingCount = await getRevisionCount(resume.id)
  if (existingCount > 0) return existingCount
  if (resume.previousBody == null) return 0

  const db = getDb()
  let inserted = 0
  if (resume.previousBody.trim().length > 0) {
    await db.insert(resumeRevisions).values({
      id: crypto.randomUUID(),
      resumeId: resume.id,
      body: resume.previousBody,
      summary: 'AI 改写前历史正文',
      source: 'initial',
      createdAt: new Date(resume.updatedAt.getTime() - 2000),
    })
    inserted += 1
  }
  if (resume.body.trim().length > 0 && resume.body !== resume.previousBody) {
    await db.insert(resumeRevisions).values({
      id: crypto.randomUUID(),
      resumeId: resume.id,
      body: resume.body,
      summary: '最近一次 AI 润色版本',
      source: 'ai',
      createdAt: new Date(resume.updatedAt.getTime() - 1000),
    })
    inserted += 1
  }
  return inserted
}

/**
 * 若当前正文与最新一条修订记录不同（例如刚手改完准备应用 AI 提案或恢复旧版），
 * 先自动备份一份里程碑快照，确保用户任何改动都可回溯。
 */
export async function snapshotCurrentBodyIfChanged(params: {
  resumeId: string
  currentBody: string
  fallbackSummary: string
  initialSummary?: string
  timestamp: Date
}) {
  if (!params.currentBody.trim()) return false
  const latest = await getLatestRevision(params.resumeId)
  if (latest && latest.body === params.currentBody) return false

  const db = getDb()
  const source: ResumeRevisionSource = latest ? 'manual' : 'initial'
  const summary = latest
    ? params.fallbackSummary
    : (params.initialSummary ?? '初始正文')

  await db.insert(resumeRevisions).values({
    id: crypto.randomUUID(),
    resumeId: params.resumeId,
    body: params.currentBody,
    summary,
    source,
    createdAt: params.timestamp,
  })
  return true
}
