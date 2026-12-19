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
import {
  deriveResumeTitleFromBody,
  isPlaceholderResumeTitle,
} from '@/lib/resume-title'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(request: Request, ctx: Ctx) {
  const { user, error } = await requireUser()
  if (error) return error
  const { id } = await ctx.params

  let payload: {
    action?: 'accept' | 'reject'
    resolvedBody?: string
    acceptedCount?: number
    totalCount?: number
  }
  try {
    payload = (await request.json()) as typeof payload
  } catch {
    return NextResponse.json({ error: '请求格式无效' }, { status: 400 })
  }

  if (payload.action !== 'accept' && payload.action !== 'reject') {
    return NextResponse.json({ error: '不支持的操作类型' }, { status: 400 })
  }

  const db = getDb()
  const [row] = await db
    .select()
    .from(resumes)
    .where(and(eq(resumes.id, id), eq(resumes.userId, user.id)))
    .limit(1)
  if (!row) return NextResponse.json({ error: '简历不存在' }, { status: 404 })

  if (payload.action === 'reject') {
    await db
      .update(resumes)
      .set({ pendingProposal: null, updatedAt: new Date() })
      .where(eq(resumes.id, id))
    return NextResponse.json({ ok: true })
  }

  const proposal = row.pendingProposal
  if (!proposal) {
    return NextResponse.json({ error: '当前没有待确认的变更提案' }, { status: 400 })
  }

  const finalBody =
    typeof payload.resolvedBody === 'string'
      ? payload.resolvedBody
      : proposal.proposedBody

  await ensureLegacyRevisionsSeeded(row)

  const now = new Date()
  await snapshotCurrentBodyIfChanged({
    resumeId: id,
    currentBody: row.body,
    fallbackSummary: 'AI 改写前自动备份',
    initialSummary: '初始正文',
    timestamp: new Date(now.getTime() - 1000),
  })

  const isPartial =
    typeof payload.acceptedCount === 'number' &&
    typeof payload.totalCount === 'number' &&
    payload.totalCount > 0 &&
    payload.acceptedCount < payload.totalCount

  const summary = isPartial
    ? `${proposal.summary}（采纳 ${payload.acceptedCount}/${payload.totalCount} 处）`
    : proposal.summary

  await db.insert(resumeRevisions).values({
    id: crypto.randomUUID(),
    resumeId: id,
    body: finalBody,
    summary,
    source: 'ai',
    createdAt: now,
  })

  const nextPreviousBody = row.body.trim() ? row.body : row.previousBody
  const autoTitle = isPlaceholderResumeTitle(row.title)
    ? deriveResumeTitleFromBody(finalBody)
    : null
  const nextTitle = autoTitle ?? row.title

  await db
    .update(resumes)
    .set({
      title: nextTitle,
      body: finalBody,
      previousBody: nextPreviousBody,
      pendingProposal: null,
      updatedAt: now,
    })
    .where(eq(resumes.id, id))

  const revisionCount = await getRevisionCount(id)

  return NextResponse.json({
    title: nextTitle,
    body: finalBody,
    previousBody: nextPreviousBody,
    revisionCount,
  })
}
