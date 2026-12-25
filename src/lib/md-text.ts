/**
 * 轻量 Markdown 文本清洗、块级拆分与行内富文本解析工具。
 * 供 PDF / Word 导出保留粗体/斜体/代码/链接样式，以及标题推导与划词模糊匹配共用。
 */

export type InlineMdToken = {
  text: string
  bold?: boolean
  italic?: boolean
  code?: boolean
  href?: string
}

export type MarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3 | 4; text: string }
  | { type: 'list'; items: string[] }
  | { type: 'paragraph'; text: string }

export function stripMd(text: string) {
  return text
    .replace(/^#{1,4}\s+/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/(?<!\*)\*(?!\*)([^*]+?)\*(?!\*)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
}

export function splitBlocks(text: string) {
  return text
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
}

export function isListBlock(block: string) {
  return block
    .split('\n')
    .every((line) => /^\s*[-*+]\s+/.test(line) || /^\s*\d+\.\s+/.test(line))
}

export function listItems(block: string) {
  return block
    .split('\n')
    .map((line) => line.replace(/^\s*(?:[-*+]|\d+\.)\s+/, '').trim())
    .filter(Boolean)
}

/**
 * 将章节内的 Markdown 文本按语义拆分为标题（# ~ ####）、列表和段落，
 * 避免“### 公司 · 职位”紧跟列表项时被粘连成同一段落而丢失加粗标题层级。
 */
export function parseMarkdownBlocks(text: string): MarkdownBlock[] {
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  const blocks: MarkdownBlock[] = []
  let listBuf: string[] = []
  let paraBuf: string[] = []

  const flushList = () => {
    if (listBuf.length > 0) {
      blocks.push({ type: 'list', items: listBuf })
      listBuf = []
    }
  }

  const flushPara = () => {
    if (paraBuf.length > 0) {
      blocks.push({ type: 'paragraph', text: paraBuf.join('\n') })
      paraBuf = []
    }
  }

  for (const rawLine of lines) {
    const trimmed = rawLine.trim()
    if (!trimmed) {
      flushList()
      flushPara()
      continue
    }

    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/)
    if (headingMatch) {
      flushList()
      flushPara()
      blocks.push({
        type: 'heading',
        level: headingMatch[1].length as 1 | 2 | 3 | 4,
        text: headingMatch[2].trim(),
      })
      continue
    }

    const listMatch = rawLine.match(/^\s*(?:[-*+•]|\d+\.)\s+(.+)$/)
    if (listMatch) {
      flushPara()
      listBuf.push(listMatch[1].trim())
      continue
    }

    flushList()
    paraBuf.push(trimmed)
  }

  flushList()
  flushPara()
  return blocks
}

const INLINE_TOKEN_RE =
  /\[([^\]]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)|\*\*(.+?)\*\*|__(.+?)__|`([^`]+)`|(?<!\*)\*(?!\*)([^*]+?)\*(?!\*)/g

/**
 * 解析单行 Markdown 内的粗体、斜体、行内代码与超链接（支持链接内嵌粗体）。
 * 供 PDF 与 Word 导出器渲染富文本样式，避免直接 stripMd 丢失排版层次。
 */
export function parseInlineMarkdown(
  text: string,
  inherited?: Pick<InlineMdToken, 'bold' | 'italic' | 'href'>,
): InlineMdToken[] {
  const tokens: InlineMdToken[] = []
  let lastIndex = 0

  for (const match of text.matchAll(INLINE_TOKEN_RE)) {
    const index = match.index ?? 0
    if (index > lastIndex) {
      tokens.push({
        text: text.slice(lastIndex, index),
        ...inherited,
      })
    }

    const [, linkLabel, linkHref, boldStar, boldUnder, codeText, italicText] =
      match

    if (linkLabel !== undefined && linkHref !== undefined) {
      // 允许链接文案里嵌套加粗（如 [**项目名**](https://...)）
      tokens.push(
        ...parseInlineMarkdown(linkLabel, { ...inherited, href: linkHref }),
      )
    } else if (boldStar !== undefined || boldUnder !== undefined) {
      const inner = boldStar ?? boldUnder
      tokens.push(
        ...parseInlineMarkdown(inner, { ...inherited, bold: true }),
      )
    } else if (codeText !== undefined) {
      tokens.push({ text: codeText, ...inherited, code: true })
    } else if (italicText !== undefined) {
      tokens.push(
        ...parseInlineMarkdown(italicText, { ...inherited, italic: true }),
      )
    }

    lastIndex = index + match[0].length
  }

  if (lastIndex < text.length) {
    tokens.push({
      text: text.slice(lastIndex),
      ...inherited,
    })
  }

  return tokens.filter((token) => token.text.length > 0)
}
