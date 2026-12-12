import { NAMED_SECTIONS, type NamedSection } from '@/lib/constants'

export const PREAMBLE_TARGET = '文首' as const
export type EditableSectionTarget = typeof PREAMBLE_TARGET | NamedSection

export type UnrecognizedSection = { title: string; body: string }

export type ParsedResume = {
  preamble: string
  named: Partial<Record<NamedSection, string>>
  unrecognized: UnrecognizedSection[]
}

const namedSet = new Set<string>(NAMED_SECTIONS)

export function parseResumeBody(body: string): ParsedResume {
  const named: Partial<Record<NamedSection, string>> = {}
  const unrecognized: UnrecognizedSection[] = []
  const chunks = body.replace(/\r\n/g, '\n').split(/^## /m)

  const preamble = (chunks.shift() ?? '').trim()
  for (const chunk of chunks) {
    const newline = chunk.indexOf('\n')
    const title = (newline === -1 ? chunk : chunk.slice(0, newline)).trim()
    const content = (newline === -1 ? '' : chunk.slice(newline + 1)).trim()
    if (namedSet.has(title)) {
      named[title as NamedSection] = content
    } else {
      unrecognized.push({ title, body: content })
    }
  }

  return { preamble, named, unrecognized }
}

export function isNamedSection(title: string): title is NamedSection {
  return namedSet.has(title)
}

export function detectSectionAtLine(body: string, lineNumber: number): string {
  const lines = body.replace(/\r\n/g, '\n').split('\n')
  const limit = Math.min(Math.max(1, lineNumber), lines.length)
  let current: string = PREAMBLE_TARGET
  for (let i = 0; i < limit; i += 1) {
    const line = lines[i]
    if (line.startsWith('## ')) {
      const title = line.slice(3).trim()
      if (title) current = title
    }
  }
  return current
}

type OrderedSectionBlock = {
  title: string
  body: string
}

function splitOrderedSections(markdown: string): {
  preamble: string
  sections: OrderedSectionBlock[]
} {
  const normalized = markdown.replace(/\r\n/g, '\n')
  const chunks = normalized.split(/^## /m)
  const preamble = (chunks.shift() ?? '').trim()
  const sections: OrderedSectionBlock[] = []

  for (const chunk of chunks) {
    const newline = chunk.indexOf('\n')
    const title = (newline === -1 ? chunk : chunk.slice(0, newline)).trim()
    const content = (newline === -1 ? '' : chunk.slice(newline + 1)).trim()
    if (title) {
      sections.push({ title, body: content })
    }
  }

  return { preamble, sections }
}

function serializeOrderedSections(
  preamble: string,
  sections: OrderedSectionBlock[],
): string {
  const parts: string[] = []
  if (preamble.trim()) {
    parts.push(preamble.trim())
  }
  for (const sec of sections) {
    const content = sec.body.trim()
    if (!content) continue
    parts.push(`## ${sec.title}\n${content}`)
  }
  return parts.join('\n\n')
}

function stripDuplicateSectionHeading(section: string, content: string): string {
  const normalized = content.replace(/\r\n/g, '\n').trim()
  const headingPrefix = `## ${section}`
  if (normalized === headingPrefix) return ''
  if (normalized.startsWith(`${headingPrefix}\n`)) {
    return normalized.slice(headingPrefix.length + 1).trim()
  }
  return normalized
}

export function replaceSectionInMarkdown(
  body: string,
  section: EditableSectionTarget,
  newContent: string,
): string {
  const { preamble, sections } = splitOrderedSections(body)

  if (section === PREAMBLE_TARGET) {
    const cleaned = newContent.replace(/\r\n/g, '\n').trim()
    return serializeOrderedSections(cleaned, sections)
  }

  const cleaned = stripDuplicateSectionHeading(section, newContent)
  const existingIndex = sections.findIndex((item) => item.title === section)

  if (existingIndex !== -1) {
    if (!cleaned) {
      sections.splice(existingIndex, 1)
    } else {
      sections[existingIndex] = { title: section, body: cleaned }
    }
    return serializeOrderedSections(preamble, sections)
  }

  if (!cleaned) {
    return serializeOrderedSections(preamble, sections)
  }

  // Insert new named section in canonical NAMED_SECTIONS order when possible
  const canonicalIndex = NAMED_SECTIONS.indexOf(section)
  let insertAt = sections.length
  for (let i = 0; i < sections.length; i += 1) {
    const secCanonical = NAMED_SECTIONS.indexOf(sections[i].title as NamedSection)
    if (secCanonical === -1 || secCanonical > canonicalIndex) {
      insertAt = i
      break
    }
  }
  sections.splice(insertAt, 0, { title: section, body: cleaned })
  return serializeOrderedSections(preamble, sections)
}

export function replaceSnippetInMarkdown(
  body: string,
  oldText: string,
  newText: string,
): { ok: true; body: string } | { ok: false; error: string } {
  const normalizedBody = body.replace(/\r\n/g, '\n')
  const normalizedOld = oldText.replace(/\r\n/g, '\n')
  const normalizedNew = newText.replace(/\r\n/g, '\n')

  if (!normalizedOld) {
    return { ok: false, error: '待替换的原文片段不能为空' }
  }

  const firstIndex = normalizedBody.indexOf(normalizedOld)
  if (firstIndex !== -1) {
    const secondIndex = normalizedBody.indexOf(
      normalizedOld,
      firstIndex + normalizedOld.length,
    )
    if (secondIndex !== -1) {
      return {
        ok: false,
        error: '匹配到多处相同原文片段，请提供更多上下文使其唯一匹配',
      }
    }
    const nextBody =
      normalizedBody.slice(0, firstIndex) +
      normalizedNew +
      normalizedBody.slice(firstIndex + normalizedOld.length)
    return { ok: true, body: nextBody }
  }

  // Fallback: match by line with trailing whitespace trimmed
  const bodyLines = normalizedBody.split('\n')
  const oldLines = normalizedOld.split('\n').map((line) => line.trimEnd())
  if (oldLines.length > 0 && oldLines.length <= bodyLines.length) {
    const matchStarts: number[] = []
    for (let i = 0; i <= bodyLines.length - oldLines.length; i += 1) {
      let matched = true
      for (let j = 0; j < oldLines.length; j += 1) {
        if (bodyLines[i + j].trimEnd() !== oldLines[j]) {
          matched = false
          break
        }
      }
      if (matched) matchStarts.push(i)
    }

    if (matchStarts.length === 1) {
      const start = matchStarts[0]
      const nextLines = [
        ...bodyLines.slice(0, start),
        ...normalizedNew.split('\n'),
        ...bodyLines.slice(start + oldLines.length),
      ]
      return { ok: true, body: nextLines.join('\n') }
    }
    if (matchStarts.length > 1) {
      return {
        ok: false,
        error: '匹配到多处相同原文片段，请提供更多上下文使其唯一匹配',
      }
    }
  }

  return {
    ok: false,
    error:
      '未在当前正文中找到匹配的原文片段，请核对原文后重试，或改用 updateSection 更新对应章节',
  }
}
