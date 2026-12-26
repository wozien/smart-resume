'use client'

import type { UIMessage } from 'ai'
import type { AppearanceConfig } from '@/lib/appearance-config'
import type { TemplateId } from '@/lib/constants'
import type { ResumeDetail, ResumeMessageMetadata } from '@/lib/types'

export function toUiMessages(detail: ResumeDetail): UIMessage[] {
  return detail.messages.map((message) => {
    const metadata: ResumeMessageMetadata | undefined =
      message.toolParts && message.toolParts.length > 0
        ? { toolParts: message.toolParts }
        : undefined
    return {
      id: message.id,
      role: message.role,
      parts: [{ type: 'text' as const, text: message.content }],
      metadata,
    }
  })
}

const BODY_PROPOSAL_TOOLS = new Set<string>([
  'tool-writeResumeBody',
  'tool-updateSection',
  'tool-replaceResumeSnippet',
])

export function hasRunningResumeTool(messages: UIMessage[]): boolean {
  const last = messages.at(-1)
  if (!last || last.role !== 'assistant') return false
  return last.parts.some((part) => {
    const candidate = part as { type?: string; state?: string }
    return (
      typeof candidate.type === 'string' &&
      BODY_PROPOSAL_TOOLS.has(candidate.type) &&
      (candidate.state === 'input-streaming' ||
        candidate.state === 'input-available')
    )
  })
}

/**
 * 将当前网页预览外观配置一并下发至导出接口，确保导出 PDF/DOCX 与预览所见即所得。
 */
export async function exportResumeDocument({
  resumeId,
  title,
  format,
  templateId,
  appearance,
}: {
  resumeId: string
  title: string
  format: 'pdf' | 'docx'
  templateId: TemplateId
  appearance: AppearanceConfig
}) {
  const style = {
    accentTheme: appearance.accentTheme,
    previewFontFamily: appearance.previewFontFamily,
    previewFontSize: appearance.previewFontSize,
    previewLineHeight: appearance.previewLineHeight,
    previewLetterSpacing: appearance.previewLetterSpacing,
    previewSectionGap: appearance.previewSectionGap,
  }
  const res = await fetch(`/api/resumes/${resumeId}/export`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ format, templateId, style }),
  })
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string }
    throw new Error(data.error ?? '导出失败')
  }
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${title || 'resume'}.${format === 'pdf' ? 'pdf' : 'docx'}`
  a.click()
  URL.revokeObjectURL(url)
}
