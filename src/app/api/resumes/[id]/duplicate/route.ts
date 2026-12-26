/**
 * 复制派生简历 API（POST /api/resumes/[id]/duplicate）。
 * 支持基于已有主简历快速派生投递新岗位的独立副本：复制正文与排版模板，
 * 保持对话上下文独立干净，支持顺手指定新标题与新目标岗位 JD，并写入初始修订记录。
 */
import { and, eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { getDb } from '@/db'
import { resumeRevisions, resumes } from '@/db/schema'
import { requireUser } from '@/lib/require-user'
import { deriveDuplicateTitle, MAX_TARGET_JD_LENGTH } from '@/lib/resume-jd'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(request: Request, ctx: Ctx) {
  const { user, error } = await requireUser()
  if (error) return error
  const { id } = await ctx.params

  let payload: {
    title?: string
    targetJd?: string
    includeTargetJd?: boolean
  } = {}
  const contentLength = request.headers.get('content-length')
  if (contentLength !== '0') {
    try {
      const text = await request.text()
      if (text.trim()) {
        payload = JSON.parse(text) as typeof payload
      }
    } catch {
      return NextResponse.json({ error: '请求格式无效' }, { status: 400 })
    }
  }

  const db = getDb()
  const [source] = await db
    .select()
    .from(resumes)
    .where(and(eq(resumes.id, id), eq(resumes.userId, user.id)))
    .limit(1)

  if (!source) {
    return NextResponse.json({ error: '源简历不存在' }, { status: 404 })
  }

  let nextTitle = typeof payload.title === 'string' ? payload.title.trim().slice(0, 60) : ''
  if (!nextTitle) {
    const existingRows = await db
      .select({ title: resumes.title })
      .from(resumes)
      .where(eq(resumes.userId, user.id))
    nextTitle = deriveDuplicateTitle(
      source.title,
      existingRows.map((row) => row.title),
    )
  }

  // 若用户传入了新的目标 JD，直接使用；否则仅当显式要求继承时复用源简历 JD
  let nextTargetJd = ''
  if (typeof payload.targetJd === 'string') {
    nextTargetJd = payload.targetJd.trim().slice(0, MAX_TARGET_JD_LENGTH)
  } else if (payload.includeTargetJd) {
    nextTargetJd = source.targetJd
  }

  const now = new Date()
  const newId = crypto.randomUUID()

  await db.insert(resumes).values({
    id: newId,
    userId: user.id,
    title: nextTitle,
    body: source.body,
    targetJd: nextTargetJd,
    jdDiagnosis: null,
    previousBody: null,
    pendingProposal: null,
    lastTemplateId: source.lastTemplateId,
    createdAt: now,
    updatedAt: now,
  })

  if (source.body.trim().length > 0) {
    await db.insert(resumeRevisions).values({
      id: crypto.randomUUID(),
      resumeId: newId,
      body: source.body,
      summary: `复制自「${source.title}」`,
      source: 'initial',
      createdAt: now,
    })
  }

  return NextResponse.json({
    id: newId,
    title: nextTitle,
    hasTargetJd: nextTargetJd.length > 0,
  })
}
