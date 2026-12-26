import { desc, eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { getDb } from '@/db'
import { resumeRevisions, resumes } from '@/db/schema'
import { DEFAULT_TEMPLATE_ID, UNNAMED_TITLE } from '@/lib/constants'
import { loadUserResumeOverview } from '@/lib/load-resume-overview'
import { requireUser } from '@/lib/require-user'
import {
  deriveTitleFromOverview,
  hasOverviewContent,
  renderOverviewToMarkdown,
} from '@/lib/resume-overview'
import type { ResumeListItem } from '@/lib/types'

function titleFromFilename(name: string) {
  return name.replace(/\.md$/i, '').trim() || UNNAMED_TITLE
}

function listPreview(body: string) {
  const trimmed = body.trim()
  if (!trimmed) return ''
  return trimmed.length > 1600 ? trimmed.slice(0, 1600) : trimmed
}

export async function GET() {
  const { user, error } = await requireUser()
  if (error) return error

  const db = getDb()
  const rows = await db
    .select({
      id: resumes.id,
      title: resumes.title,
      body: resumes.body,
      targetJd: resumes.targetJd,
      updatedAt: resumes.updatedAt,
    })
    .from(resumes)
    .where(eq(resumes.userId, user.id))
    .orderBy(desc(resumes.updatedAt))

  const items: ResumeListItem[] = rows.map((row) => ({
    id: row.id,
    title: row.title,
    updatedAt: row.updatedAt.toISOString(),
    hasBody: row.body.trim().length > 0,
    hasTargetJd: row.targetJd.trim().length > 0,
    preview: listPreview(row.body),
  }))
  return NextResponse.json({ resumes: items })
}

export async function POST(request: Request) {
  const { user, error } = await requireUser()
  if (error) return error

  let payload: {
    title?: string
    body?: string
    filename?: string
    fromOverview?: boolean
  }
  try {
    payload = (await request.json()) as typeof payload
  } catch {
    return NextResponse.json({ error: '请求格式无效' }, { status: 400 })
  }

  let body = typeof payload.body === 'string' ? payload.body : ''
  let title =
    (typeof payload.title === 'string' && payload.title.trim()) ||
    (typeof payload.filename === 'string' ? titleFromFilename(payload.filename) : UNNAMED_TITLE)

  if (payload.fromOverview) {
    const overview = await loadUserResumeOverview(user.id)
    if (!hasOverviewContent(overview)) {
      return NextResponse.json(
        { error: '个人中心「简历概况」暂无内容，请先填写并保存后再创建' },
        { status: 400 },
      )
    }
    body = renderOverviewToMarkdown(overview)
    if (!(typeof payload.title === 'string' && payload.title.trim())) {
      title = deriveTitleFromOverview(overview)
    }
  }

  const now = new Date()
  const id = crypto.randomUUID()
  const db = getDb()
  await db.insert(resumes).values({
    id,
    userId: user.id,
    title,
    body,
    lastTemplateId: DEFAULT_TEMPLATE_ID,
    createdAt: now,
    updatedAt: now,
  })

  if (payload.fromOverview && body.trim().length > 0) {
    await db.insert(resumeRevisions).values({
      id: crypto.randomUUID(),
      resumeId: id,
      body,
      summary: '从个人中心「简历概况」初始化',
      source: 'initial',
      createdAt: now,
    })
  }

  return NextResponse.json({ id, title })
}
