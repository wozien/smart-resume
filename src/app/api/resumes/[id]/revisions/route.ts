import { and, desc, eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { getDb } from '@/db'
import { resumeRevisions, resumes } from '@/db/schema'
import { requireUser } from '@/lib/require-user'
import {
  ensureLegacyRevisionsSeeded,
  getRevisionCount,
  toRevisionDto,
} from '@/lib/resume-revisions'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(_request: Request, ctx: Ctx) {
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

  await ensureLegacyRevisionsSeeded(row)

  const rows = await db
    .select()
    .from(resumeRevisions)
    .where(eq(resumeRevisions.resumeId, id))
    .orderBy(desc(resumeRevisions.createdAt))
    .limit(50)

  return NextResponse.json({
    revisions: rows.map(toRevisionDto),
  })
}

export async function POST(request: Request, ctx: Ctx) {
  const { user, error } = await requireUser()
  if (error) return error
  const { id } = await ctx.params

  let payload: { summary?: string; body?: string }
  try {
    payload = (await request.json()) as { summary?: string; body?: string }
  } catch {
    payload = {}
  }

  const db = getDb()
  const [row] = await db
    .select()
    .from(resumes)
    .where(and(eq(resumes.id, id), eq(resumes.userId, user.id)))
    .limit(1)
  if (!row) return NextResponse.json({ error: '简历不存在' }, { status: 404 })

  const body = typeof payload.body === 'string' ? payload.body : row.body
  if (!body.trim()) {
    return NextResponse.json({ error: '正文为空，无法保存快照' }, { status: 400 })
  }

  await ensureLegacyRevisionsSeeded(row)

  const summary = payload.summary?.trim().slice(0, 80) || '手动保存快照'
  const now = new Date()
  const revisionRow = {
    id: crypto.randomUUID(),
    resumeId: id,
    body,
    summary,
    source: 'manual' as const,
    createdAt: now,
  }

  await db.insert(resumeRevisions).values(revisionRow)
  const revisionCount = await getRevisionCount(id)

  return NextResponse.json({
    revision: toRevisionDto(revisionRow),
    revisionCount,
  })
}
