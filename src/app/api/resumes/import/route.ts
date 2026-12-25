/**
 * 多格式简历导入 API（POST /api/resumes/import）。
 * 支持 multipart/form-data 上传 .pdf / .docx / .md / .txt，或 application/json 粘贴纯文本旧简历。
 * Markdown 直接落库；非 Markdown 格式提取纯文本后，已配模型时交由 Agent 清洗为 5 章节 Markdown，
 * 未配模型时兜底写入源码区避免数据丢失。
 */
import { eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { getDb } from '@/db'
import { modelConfigs, resumeRevisions, resumes } from '@/db/schema'
import { DEFAULT_TEMPLATE_ID, UNNAMED_TITLE } from '@/lib/constants'
import {
  buildImportCleanupPrompt,
  cleanExtractedResumeText,
  extractResumeFromFile,
} from '@/lib/import-resume'
import { requireUser } from '@/lib/require-user'

export async function POST(request: Request) {
  const { user, error } = await requireUser()
  if (error) return error

  const contentType = request.headers.get('content-type') ?? ''

  let kind: 'markdown' | 'raw-text' = 'raw-text'
  let extractedText = ''
  let title = UNNAMED_TITLE
  let sourceLabel = '粘贴纯文本'

  if (contentType.includes('multipart/form-data')) {
    let formData: FormData
    try {
      formData = await request.formData()
    } catch {
      return NextResponse.json({ error: '上传表单格式无效' }, { status: 400 })
    }

    const file = formData.get('file')
    if (!(file instanceof File)) {
      return NextResponse.json({ error: '请选择要导入的简历文件' }, { status: 400 })
    }

    const result = await extractResumeFromFile(file)
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status ?? 400 },
      )
    }

    kind = result.kind
    extractedText = result.text
    title = result.title
    sourceLabel = result.sourceLabel
  } else {
    let payload: { rawText?: string; title?: string }
    try {
      payload = (await request.json()) as typeof payload
    } catch {
      return NextResponse.json({ error: '请求格式无效' }, { status: 400 })
    }

    const cleaned = cleanExtractedResumeText(
      typeof payload.rawText === 'string' ? payload.rawText : '',
    )
    if (cleaned.length < 10) {
      return NextResponse.json(
        { error: '粘贴的简历文本过短，请至少粘贴 10 个字以上的旧简历内容' },
        { status: 400 },
      )
    }

    kind = 'raw-text'
    extractedText = cleaned
    title =
      (typeof payload.title === 'string' && payload.title.trim().slice(0, 48)) ||
      UNNAMED_TITLE
    sourceLabel = '粘贴纯文本'
  }

  const db = getDb()
  const now = new Date()
  const id = crypto.randomUUID()

  if (kind === 'markdown') {
    await db.insert(resumes).values({
      id,
      userId: user.id,
      title,
      body: extractedText,
      lastTemplateId: DEFAULT_TEMPLATE_ID,
      createdAt: now,
      updatedAt: now,
    })

    await db.insert(resumeRevisions).values({
      id: crypto.randomUUID(),
      resumeId: id,
      body: extractedText,
      summary: `导入 Markdown（${sourceLabel}）`,
      source: 'initial',
      createdAt: now,
    })

    return NextResponse.json({
      id,
      title,
      mode: 'markdown' as const,
      charCount: extractedText.length,
      initialPrompt: null,
      modelConfigured: true,
    })
  }

  // 检查用户是否已配置 BYOK 模型：已配置则走 AI 清洗整理流，未配置则直接保存提取文本到源码区兜底
  const [config] = await db
    .select({ userId: modelConfigs.userId })
    .from(modelConfigs)
    .where(eq(modelConfigs.userId, user.id))
    .limit(1)
  const modelConfigured = Boolean(config)

  const initialBody = modelConfigured ? '' : extractedText
  await db.insert(resumes).values({
    id,
    userId: user.id,
    title,
    body: initialBody,
    lastTemplateId: DEFAULT_TEMPLATE_ID,
    createdAt: now,
    updatedAt: now,
  })

  if (!modelConfigured) {
    await db.insert(resumeRevisions).values({
      id: crypto.randomUUID(),
      resumeId: id,
      body: extractedText,
      summary: `导入纯文本（${sourceLabel}）`,
      source: 'initial',
      createdAt: now,
    })

    return NextResponse.json({
      id,
      title,
      mode: 'raw-fallback' as const,
      charCount: extractedText.length,
      initialPrompt: null,
      modelConfigured: false,
    })
  }

  const initialPrompt = buildImportCleanupPrompt(extractedText, sourceLabel)
  return NextResponse.json({
    id,
    title,
    mode: 'ai-cleanup' as const,
    charCount: extractedText.length,
    initialPrompt,
    modelConfigured: true,
  })
}
