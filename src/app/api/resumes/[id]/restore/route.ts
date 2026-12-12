import { and, eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { getDb } from '@/db'
import { resumeRevisions, resumes } from '@/db/schema'
import { requireUser } from '@/lib/require-user'
import {
  ensureLegacyRevisionsSeeded,
  getRevisionCount,
  snapshotCurrentBodyIfChanged,
} from '@/lib/resume-revisions'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(_request: Request, ctx: Ctx) {
  const { user, error } = await requireUser()
  if (error) return error
  const { id } = await ctx.params
  const db = getDb()
  const [row] = await db
    .select()
    .from(resumes)
    .where(and(eq(resumes.id, id), eq(resumes.userId, user.id)))
    .limit(1)
  if (!row) return NextResponse.json({ error: '简历不存在' }, { status: 404 })
  if (row.previousBody == null) {
    return NextResponse.json({ error: '没有可恢复的修订' }, { status: 400 })
  }

  await ensureLegacyRevisionsSeeded(row)
  const now = new Date()
  await snapshotCurrentBodyIfChanged({
    resumeId: id,
    currentBody: row.body,
    fallbackSummary: '恢复修订前自动备份',
    timestamp: new Date(now.getTime() - 1000),
  })

  await db.insert(resumeRevisions).values({
    id: crypto.randomUUID(),
    resumeId: id,
    body: row.previousBody,
    summary: '恢复到上一版修订',
    source: 'restore',
    createdAt: now,
  })

  await db
    .update(resumes)
    .set({
      body: row.previousBody,
      previousBody: row.body,
      pendingProposal: null,
      updatedAt: now,
    })
    .where(eq(resumes.id, id))

  const revisionCount = await getRevisionCount(id)
  return NextResponse.json({
    body: row.previousBody,
    previousBody: row.body,
    revisionCount,
  })
}
