import { and, eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { getDb } from '@/db'
import { resumeRevisions, resumes } from '@/db/schema'
import { requireUser } from '@/lib/require-user'
import {
  getRevisionCount,
  snapshotCurrentBodyIfChanged,
} from '@/lib/resume-revisions'

type Ctx = { params: Promise<{ id: string; revisionId: string }> }

export async function POST(_request: Request, ctx: Ctx) {
  const { user, error } = await requireUser()
  if (error) return error
  const { id, revisionId } = await ctx.params

  const db = getDb()
  const [row] = await db
    .select()
    .from(resumes)
    .where(and(eq(resumes.id, id), eq(resumes.userId, user.id)))
    .limit(1)
  if (!row) return NextResponse.json({ error: '简历不存在' }, { status: 404 })

  const [target] = await db
    .select()
    .from(resumeRevisions)
    .where(and(eq(resumeRevisions.id, revisionId), eq(resumeRevisions.resumeId, id)))
    .limit(1)
  if (!target) {
    return NextResponse.json({ error: '目标修订版本不存在' }, { status: 404 })
  }

  const now = new Date()
  await snapshotCurrentBodyIfChanged({
    resumeId: id,
    currentBody: row.body,
    fallbackSummary: '恢复修订前自动备份',
    initialSummary: '恢复修订前初始正文',
    timestamp: new Date(now.getTime() - 1000),
  })

  await db.insert(resumeRevisions).values({
    id: crypto.randomUUID(),
    resumeId: id,
    body: target.body,
    summary: `恢复自：${target.summary}`.slice(0, 80),
    source: 'restore',
    createdAt: now,
  })

  const nextPreviousBody = row.body.trim() ? row.body : row.previousBody
  await db
    .update(resumes)
    .set({
      body: target.body,
      previousBody: nextPreviousBody,
      pendingProposal: null,
      updatedAt: now,
    })
    .where(eq(resumes.id, id))

  const revisionCount = await getRevisionCount(id)
  return NextResponse.json({
    body: target.body,
    previousBody: nextPreviousBody,
    revisionCount,
  })
}
