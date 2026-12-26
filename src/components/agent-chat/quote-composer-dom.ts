'use client'

import type { SelectedResumeQuote } from '@/lib/types'

export type ComposerPayload = {
  /** 按当前输入框中出现的先后顺序排列的引用片段 */
  quotes: SelectedResumeQuote[]
  /** 去除首尾空白后的用户指令文本（若引用位于句中，会自动替换为可读编号锚点） */
  instruction: string
  /** 纯输入文字（不含引用芯片） */
  plainText: string
}

const MARKDOWN_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 14" width="14" height="11" fill="currentColor" aria-hidden="true" style="flex-shrink:0;color:#4F62D8;"><path d="M1.2 12V2h2.2l2.1 2.9L7.6 2h2.2v10H7.8V5.5L5.5 8.5 3.2 5.5V12H1.2zm12.2 0-3-3.6h2V2h2v6.4h2L13.4 12z"/></svg>`

export function formatQuoteLineTag(quote: SelectedResumeQuote): string {
  return quote.startLine === quote.endLine
    ? `L${quote.startLine}`
    : `L${quote.startLine}-${quote.endLine}`
}

export function summarizeQuoteText(text: string, maxChars: number): string {
  const singleLine = text.replace(/\s+/g, ' ').trim()
  if (singleLine.length <= maxChars) return singleLine
  return `${singleLine.slice(0, maxChars)}...`
}

/**
 * 构造插入到 contentEditable 中的原子内联引用芯片 DOM（contenteditable="false"）。
 * 风格参考内联 @mention 芯片：`M↓ 章节·行号 "截断预览..." ×`，支持单行流式混排与 Backspace 整块删除。
 */
export function buildQuoteChipElement(
  quote: SelectedResumeQuote,
  compact: boolean,
): HTMLSpanElement {
  const chip = document.createElement('span')
  chip.contentEditable = 'false'
  chip.dataset.quoteId = quote.id
  chip.className = 'chat-quote-chip'

  const iconWrap = document.createElement('span')
  iconWrap.className = 'chat-quote-chip-icon'
  iconWrap.innerHTML = MARKDOWN_ICON_SVG

  const label = document.createElement('span')
  label.className = 'chat-quote-chip-label'
  label.textContent = `${quote.section}·${formatQuoteLineTag(quote)}`

  const snippet = document.createElement('span')
  snippet.className = 'chat-quote-chip-snippet'
  snippet.textContent = `"${summarizeQuoteText(quote.text, compact ? 16 : 26)}"`

  const removeBtn = document.createElement('button')
  removeBtn.type = 'button'
  removeBtn.dataset.quoteRemove = quote.id
  removeBtn.className = 'chat-quote-chip-remove'
  removeBtn.setAttribute(
    'aria-label',
    `移除 ${quote.section} ${formatQuoteLineTag(quote)} 引用`,
  )
  removeBtn.textContent = '×'

  chip.append(iconWrap, label, snippet, removeBtn)
  return chip
}

export function isRangeInside(range: Range, root: HTMLElement): boolean {
  return (
    root.contains(range.startContainer) && root.contains(range.endContainer)
  )
}

export function placeCaretAtEnd(root: HTMLElement) {
  const selection = window.getSelection()
  if (!selection) return
  const range = document.createRange()
  range.selectNodeContents(root)
  range.collapse(false)
  selection.removeAllRanges()
  selection.addRange(range)
}

export function placeCaretAfterNode(node: Node) {
  const selection = window.getSelection()
  if (!selection) return
  const range = document.createRange()
  range.setStartAfter(node)
  range.collapse(true)
  selection.removeAllRanges()
  selection.addRange(range)
}

export function findQuoteChipBeforeCaret(
  root: HTMLElement,
  range: Range,
): HTMLElement | null {
  if (!range.collapsed) return null
  const { startContainer, startOffset } = range

  // 情况 1：光标位于容器直接子节点边界（startContainer === root）
  if (startContainer === root) {
    if (startOffset === 0) return null
    const prev = root.childNodes[startOffset - 1]
    if (prev instanceof HTMLElement && prev.dataset.quoteId) return prev
    // 若芯片后面紧跟单个空格文本节点，再往回看一步
    if (
      prev &&
      prev.nodeType === Node.TEXT_NODE &&
      (prev.textContent === ' ' || prev.textContent === '\u00A0') &&
      startOffset >= 2
    ) {
      const beforeSpace = root.childNodes[startOffset - 2]
      if (beforeSpace instanceof HTMLElement && beforeSpace.dataset.quoteId) {
        return beforeSpace
      }
    }
    return null
  }

  // 情况 2：光标位于文本节点起始位置（offset === 0）或仅隔一个尾随空格（offset === 1）
  if (startContainer.nodeType === Node.TEXT_NODE) {
    const text = startContainer.textContent ?? ''
    if (
      startOffset === 0 ||
      (startOffset === 1 && (text[0] === ' ' || text[0] === '\u00A0'))
    ) {
      let prev: Node | null = startContainer.previousSibling
      if (
        !prev &&
        startContainer.parentNode &&
        startContainer.parentNode !== root
      ) {
        prev = startContainer.parentNode.previousSibling
      }
      if (prev instanceof HTMLElement && prev.dataset.quoteId) {
        return prev
      }
    }
  }

  return null
}

/**
 * 从 contentEditable DOM 遍历提取有序引用与指令正文。
 * 若所有引用均位于句首，保持干净的指令正文；若引用穿插在句中，则用编号锚点标明引用位置。
 */
export function readComposerPayload(
  root: HTMLElement | null,
  quoteMap: Map<string, SelectedResumeQuote>,
): ComposerPayload {
  if (!root) return { quotes: [], instruction: '', plainText: '' }

  type Token =
    | { kind: 'text'; value: string }
    | { kind: 'quote'; quote: SelectedResumeQuote }

  const tokens: Token[] = []

  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const val = (node.textContent ?? '').replace(/\u00A0/g, ' ')
      if (val) tokens.push({ kind: 'text', value: val })
      return
    }
    if (!(node instanceof HTMLElement)) return
    if (node.dataset.quoteId) {
      const quote = quoteMap.get(node.dataset.quoteId)
      if (quote) tokens.push({ kind: 'quote', quote })
      return
    }
    if (node.tagName === 'BR') {
      tokens.push({ kind: 'text', value: '\n' })
      return
    }
    const isBlock =
      node !== root && (node.tagName === 'DIV' || node.tagName === 'P')
    if (isBlock && tokens.length > 0) {
      tokens.push({ kind: 'text', value: '\n' })
    }
    node.childNodes.forEach(walk)
  }

  root.childNodes.forEach(walk)

  const orderedQuotes: SelectedResumeQuote[] = []
  const plainParts: string[] = []
  let sawNonWhitespaceTextBeforeQuote = false
  let sawText = false

  for (const token of tokens) {
    if (token.kind === 'text') {
      plainParts.push(token.value)
      if (token.value.trim().length > 0) {
        sawText = true
      }
    } else {
      if (sawText) sawNonWhitespaceTextBeforeQuote = true
      orderedQuotes.push(token.quote)
    }
  }

  const plainText = plainParts
    .join('')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

  let instruction = plainText
  if (sawNonWhitespaceTextBeforeQuote && orderedQuotes.length > 0) {
    let quoteSeq = 0
    const inlineParts: string[] = []
    for (const token of tokens) {
      if (token.kind === 'text') {
        inlineParts.push(token.value)
      } else {
        quoteSeq += 1
        const q = token.quote
        inlineParts.push(
          `「引用#${quoteSeq}（${q.section}·${formatQuoteLineTag(q)}）」`,
        )
      }
    }
    instruction = inlineParts
      .join('')
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  }

  return { quotes: orderedQuotes, instruction, plainText }
}
