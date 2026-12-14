import { NAMED_SECTIONS, type NamedSection } from '@/lib/constants'
import { stripMd } from '@/lib/md-text'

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

export type SectionLocation = {
  title: string
  headingLine: number
  startLine: number
  endLine: number
  content: string
  fullBlock: string
}

/**
 * Returns 1-based line ranges and Markdown content for every `## ` section
 * (plus preamble when non-empty) in the resume body.
 */
export function listSectionLocations(body: string): SectionLocation[] {
  const normalized = body.replace(/\r\n/g, '\n')
  const lines = normalized.split('\n')
  const locations: SectionLocation[] = []

  const headingIndices: { title: string; index: number }[] = []
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].startsWith('## ')) {
      const title = lines[i].slice(3).trim()
      if (title) headingIndices.push({ title, index: i })
    }
  }

  // Preamble before first `## `
  const firstHeadingIdx =
    headingIndices.length > 0 ? headingIndices[0].index : lines.length
  let preStart = 0
  let preEnd = firstHeadingIdx - 1
  while (preStart <= preEnd && !lines[preStart].trim()) preStart += 1
  while (preEnd >= preStart && !lines[preEnd].trim()) preEnd -= 1
  if (preStart <= preEnd) {
    const preText = lines.slice(preStart, preEnd + 1).join('\n')
    locations.push({
      title: PREAMBLE_TARGET,
      headingLine: preStart + 1,
      startLine: preStart + 1,
      endLine: preEnd + 1,
      content: preText,
      fullBlock: preText,
    })
  }

  for (let h = 0; h < headingIndices.length; h += 1) {
    const { title, index } = headingIndices[h]
    const nextIndex =
      h + 1 < headingIndices.length ? headingIndices[h + 1].index : lines.length
    let endIdx = nextIndex - 1
    while (endIdx > index && !lines[endIdx].trim()) endIdx -= 1
    const contentLines = lines.slice(index + 1, endIdx + 1)
    const fullLines = lines.slice(index, endIdx + 1)
    locations.push({
      title,
      headingLine: index + 1,
      startLine: index + 1,
      endLine: endIdx + 1,
      content: contentLines.join('\n').trim(),
      fullBlock: fullLines.join('\n').trimEnd(),
    })
  }

  return locations
}

export function findSectionLocation(
  body: string,
  sectionTitle: string,
): SectionLocation | null {
  return (
    listSectionLocations(body).find((item) => item.title === sectionTitle) ??
    null
  )
}

function normalizeForLooseMatch(text: string): string {
  return stripMd(text)
    .replace(/^\s*(?:[-*+•]|\d+\.)\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Maps a rendered plain-text selection from ResumePreview back to the exact
 * Markdown source snippet and 1-based line range when possible.
 */
export function resolvePreviewSelectionInMarkdown(
  body: string,
  selectedPlainText: string,
  sectionHint?: string | null,
): {
  section: string
  startLine: number
  endLine: number
  text: string
} {
  const trimmedSelection = selectedPlainText.replace(/\r\n/g, '\n').trim()
  const normalizedBody = body.replace(/\r\n/g, '\n')
  const lines = normalizedBody.split('\n')

  const scoped = sectionHint ? findSectionLocation(normalizedBody, sectionHint) : null
  const scopeStart = scoped ? scoped.startLine - 1 : 0
  const scopeEnd = scoped ? scoped.endLine - 1 : lines.length - 1

  // 1. Exact raw substring match inside scoped section, then whole body
  const searchRanges: [number, number][] = scoped
    ? [
        [scopeStart, scopeEnd],
        [0, lines.length - 1],
      ]
    : [[0, lines.length - 1]]

  for (const [startIdx, endIdx] of searchRanges) {
    const slice = lines.slice(startIdx, endIdx + 1).join('\n')
    const idx = slice.indexOf(trimmedSelection)
    if (idx !== -1) {
      const before = slice.slice(0, idx)
      const startLine = startIdx + before.split('\n').length
      const endLine = startLine + trimmedSelection.split('\n').length - 1
      return {
        section: sectionHint || detectSectionAtLine(normalizedBody, startLine),
        startLine,
        endLine,
        text: trimmedSelection,
      }
    }
  }

  // 2. Normalized plain-text line matching (strips Markdown syntax like **bold**, - bullets)
  const targetLines = trimmedSelection
    .split('\n')
    .map(normalizeForLooseMatch)
    .filter(Boolean)

  if (targetLines.length > 0) {
    for (const [startIdx, endIdx] of searchRanges) {
      const normalizedLines: { idx: number; norm: string }[] = []
      for (let i = startIdx; i <= endIdx; i += 1) {
        const norm = normalizeForLooseMatch(lines[i])
        if (norm) normalizedLines.push({ idx: i, norm })
      }

      if (targetLines.length === 1) {
        const needle = targetLines[0]
        const hit = normalizedLines.find((entry) => entry.norm.includes(needle))
        if (hit) {
          const lineNumber = hit.idx + 1
          return {
            section:
              sectionHint || detectSectionAtLine(normalizedBody, lineNumber),
            startLine: lineNumber,
            endLine: lineNumber,
            text: lines[hit.idx],
          }
        }
      } else {
        const firstNeedle = targetLines[0]
        const lastNeedle = targetLines[targetLines.length - 1]
        for (let i = 0; i < normalizedLines.length; i += 1) {
          if (!normalizedLines[i].norm.includes(firstNeedle)) continue
          const maxSpan = Math.min(
            normalizedLines.length - 1,
            i + targetLines.length + 2,
          )
          for (let j = i; j <= maxSpan; j += 1) {
            if (normalizedLines[j].norm.includes(lastNeedle)) {
              const firstLineIdx = normalizedLines[i].idx
              const lastLineIdx = normalizedLines[j].idx
              const rawText = lines
                .slice(firstLineIdx, lastLineIdx + 1)
                .join('\n')
              return {
                section:
                  sectionHint ||
                  detectSectionAtLine(normalizedBody, firstLineIdx + 1),
                startLine: firstLineIdx + 1,
                endLine: lastLineIdx + 1,
                text: rawText,
              }
            }
          }
        }
      }
    }
  }

  // 3. Fallback: keep rendered text with section bounds
  const fallbackStart = scoped?.startLine ?? 1
  const fallbackEnd = scoped?.endLine ?? fallbackStart
  return {
    section: sectionHint || PREAMBLE_TARGET,
    startLine: fallbackStart,
    endLine: fallbackEnd,
    text: trimmedSelection,
  }
}
