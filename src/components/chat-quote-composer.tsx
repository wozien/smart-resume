'use client'

import { X } from 'lucide-react'
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
  type MouseEvent,
} from 'react'
import type { SelectedResumeQuote } from '@/lib/types'
import { cn } from '@/lib/utils'

export type ComposerPayload = {
  /** 按当前输入框中出现的先后顺序排列的引用片段 */
  quotes: SelectedResumeQuote[]
  /** 去除首尾空白后的用户指令文本（若引用位于句中，会自动替换为可读编号锚点） */
  instruction: string
  /** 纯输入文字（不含引用芯片） */
  plainText: string
}

export type ChatQuoteComposerHandle = {
  focus: () => void
  clear: () => void
  setText: (text: string) => void
  appendLine: (line: string) => void
  getPayload: () => ComposerPayload
}

const MARKDOWN_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 14" width="14" height="11" fill="currentColor" aria-hidden="true" style="flex-shrink:0;color:#4F62D8;"><path d="M1.2 12V2h2.2l2.1 2.9L7.6 2h2.2v10H7.8V5.5L5.5 8.5 3.2 5.5V12H1.2zm12.2 0-3-3.6h2V2h2v6.4h2L13.4 12z"/></svg>`

function formatQuoteLineTag(quote: SelectedResumeQuote): string {
  return quote.startLine === quote.endLine
    ? `L${quote.startLine}`
    : `L${quote.startLine}-${quote.endLine}`
}

function summarizeQuoteText(text: string, maxChars: number): string {
  const singleLine = text.replace(/\s+/g, ' ').trim()
  if (singleLine.length <= maxChars) return singleLine
  return `${singleLine.slice(0, maxChars)}...`
}

/**
 * 构造插入到 contentEditable 中的原子内联引用芯片 DOM（contenteditable="false"）。
 * 风格参考内联 @mention 芯片：`M↓ 章节·行号 "截断预览..." ×`，支持单行流式混排与 Backspace 整块删除。
 */
function buildQuoteChipElement(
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

function isRangeInside(range: Range, root: HTMLElement): boolean {
  return (
    root.contains(range.startContainer) && root.contains(range.endContainer)
  )
}

function placeCaretAtEnd(root: HTMLElement) {
  const selection = window.getSelection()
  if (!selection) return
  const range = document.createRange()
  range.selectNodeContents(root)
  range.collapse(false)
  selection.removeAllRanges()
  selection.addRange(range)
}

function placeCaretAfterNode(node: Node) {
  const selection = window.getSelection()
  if (!selection) return
  const range = document.createRange()
  range.setStartAfter(node)
  range.collapse(true)
  selection.removeAllRanges()
  selection.addRange(range)
}

function findQuoteChipBeforeCaret(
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
 * 富文本内联引用输入舱：
 * - 引用片段以内联芯片直接融入输入流，支持单处与多处句中混排；
 * - 采用非受控 DOM + 命令式句柄，确保中文拼音 IME 组合输入与光标位置不抖动；
 * - 悬停或点击芯片可查看完整引用原文，支持 Backspace 或 × 逐个删除。
 */
export const ChatQuoteComposer = forwardRef<
  ChatQuoteComposerHandle,
  {
    quotes: SelectedResumeQuote[]
    disabled?: boolean
    placeholder: string
    onRemoveQuote: (id: string) => void
    onContentChange?: (state: { hasText: boolean; plainText: string }) => void
    onSubmit: () => void
  }
>(function ChatQuoteComposer(
  {
    quotes,
    disabled = false,
    placeholder,
    onRemoveQuote,
    onContentChange,
    onSubmit,
  },
  ref,
) {
  const editorRef = useRef<HTMLDivElement>(null)
  const quoteMapRef = useRef<Map<string, SelectedResumeQuote>>(new Map())
  const savedRangeRef = useRef<Range | null>(null)
  const isComposingRef = useRef(false)
  const [hasText, setHasText] = useState(false)
  const [hoveredQuoteId, setHoveredQuoteId] = useState<string | null>(null)
  const hideHoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const readPayload = useCallback((): ComposerPayload => {
    const root = editorRef.current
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
        const quote = quoteMapRef.current.get(node.dataset.quoteId)
        if (quote) tokens.push({ kind: 'quote', quote })
        return
      }
      if (node.tagName === 'BR') {
        tokens.push({ kind: 'text', value: '\n' })
        return
      }
      const isBlock = node !== root && (node.tagName === 'DIV' || node.tagName === 'P')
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

    // 若所有引用均位于句首，保持干净的指令正文；若引用穿插在句中，则用编号锚点标明引用位置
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
          inlineParts.push(`「引用#${quoteSeq}（${q.section}·${formatQuoteLineTag(q)}）」`)
        }
      }
      instruction = inlineParts
        .join('')
        .replace(/[ \t]{2,}/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
    }

    return { quotes: orderedQuotes, instruction, plainText }
  }, [])

  const notifyContentState = useCallback(() => {
    const root = editorRef.current
    if (!root) return
    const chipNodes = root.querySelectorAll<HTMLElement>('[data-quote-id]')
    const domIds = new Set<string>()
    chipNodes.forEach((node) => {
      if (node.dataset.quoteId) domIds.add(node.dataset.quoteId)
    })

    // 若用户通过 Backspace / Cut 删除了 DOM 中的芯片，同步回父组件状态
    const removedIds: string[] = []
    quoteMapRef.current.forEach((_q, id) => {
      if (!domIds.has(id)) removedIds.push(id)
    })
    for (const id of removedIds) {
      quoteMapRef.current.delete(id)
      onRemoveQuote(id)
    }

    const payload = readPayload()
    const nextHasText = payload.plainText.length > 0
    setHasText(nextHasText)
    onContentChange?.({ hasText: nextHasText, plainText: payload.plainText })
  }, [onContentChange, onRemoveQuote, readPayload])

  const captureCaret = useCallback(() => {
    const root = editorRef.current
    const selection = window.getSelection()
    if (!root || !selection || selection.rangeCount === 0) return
    const range = selection.getRangeAt(0)
    if (isRangeInside(range, root)) {
      savedRangeRef.current = range.cloneRange()
    }
  }, [])

  // 将外部 quotes prop 的增删增量同步到 contentEditable DOM，不覆盖用户正在输入的文字
  useEffect(() => {
    const root = editorRef.current
    if (!root) return

    const incomingMap = new Map(quotes.map((q) => [q.id, q]))
    const compact = quotes.length >= 2

    // 1. 移除父组件已删除的芯片（例如点击「清空全部」或达到上限淘汰旧引用）
    root.querySelectorAll<HTMLElement>('[data-quote-id]').forEach((node) => {
      const id = node.dataset.quoteId
      if (!id || !incomingMap.has(id)) {
        const next = node.nextSibling
        if (
          next &&
          next.nodeType === Node.TEXT_NODE &&
          (next.textContent === ' ' || next.textContent === '\u00A0')
        ) {
          next.remove()
        }
        node.remove()
        if (id) quoteMapRef.current.delete(id)
      }
    })

    // 2. 插入新增引用芯片（优先插在最近一次光标处，否则追加到末尾）
    let insertedLastNode: Node | null = null
    for (const quote of quotes) {
      if (quoteMapRef.current.has(quote.id)) continue
      quoteMapRef.current.set(quote.id, quote)
      const chipEl = buildQuoteChipElement(quote, compact)
      const trailingSpace = document.createTextNode(' ')

      const saved = savedRangeRef.current
      if (saved && isRangeInside(saved, root)) {
        const range = saved.cloneRange()
        range.collapse(false)
        range.insertNode(trailingSpace)
        range.insertNode(chipEl)
        savedRangeRef.current = document.createRange()
        savedRangeRef.current.setStartAfter(trailingSpace)
        savedRangeRef.current.collapse(true)
      } else {
        root.appendChild(chipEl)
        root.appendChild(trailingSpace)
      }
      insertedLastNode = trailingSpace
    }

    // 3. 多处引用时动态收紧芯片预览宽度，保证并排流畅不拥挤
    root.querySelectorAll<HTMLElement>('[data-quote-id]').forEach((node) => {
      const id = node.dataset.quoteId
      const quote = id ? incomingMap.get(id) : undefined
      if (!quote) return
      const snippetEl = node.querySelector<HTMLElement>('.chat-quote-chip-snippet')
      if (snippetEl) {
        snippetEl.textContent = `"${summarizeQuoteText(quote.text, compact ? 16 : 26)}"`
      }
    })

    if (insertedLastNode) {
      root.focus()
      placeCaretAfterNode(insertedLastNode)
      captureCaret()
    }
  }, [quotes, captureCaret])

  useEffect(() => {
    return () => {
      if (hideHoverTimerRef.current) clearTimeout(hideHoverTimerRef.current)
    }
  }, [])

  useImperativeHandle(
    ref,
    () => ({
      focus: () => {
        const root = editorRef.current
        if (!root) return
        root.focus()
        const saved = savedRangeRef.current
        if (saved && isRangeInside(saved, root)) {
          const selection = window.getSelection()
          selection?.removeAllRanges()
          selection?.addRange(saved)
        } else {
          placeCaretAtEnd(root)
        }
      },
      clear: () => {
        const root = editorRef.current
        if (!root) return
        root.innerHTML = ''
        quoteMapRef.current.clear()
        savedRangeRef.current = null
        setHoveredQuoteId(null)
        setHasText(false)
        onContentChange?.({ hasText: false, plainText: '' })
      },
      setText: (text: string) => {
        const root = editorRef.current
        if (!root) return
        // 保留已有内联引用芯片，仅替换非芯片文本
        Array.from(root.childNodes).forEach((child) => {
          if (child instanceof HTMLElement && child.dataset.quoteId) return
          child.remove()
        })
        if (root.childNodes.length > 0) {
          root.appendChild(document.createTextNode(' '))
        }
        if (text) {
          root.appendChild(document.createTextNode(text))
        }
        root.focus()
        placeCaretAtEnd(root)
        captureCaret()
        const payload = readPayload()
        setHasText(payload.plainText.length > 0)
        onContentChange?.({
          hasText: payload.plainText.length > 0,
          plainText: payload.plainText,
        })
      },
      appendLine: (line: string) => {
        const root = editorRef.current
        if (!root) return
        const current = readPayload()
        if (current.plainText) {
          root.appendChild(document.createElement('br'))
        } else if (root.childNodes.length > 0) {
          root.appendChild(document.createTextNode(' '))
        }
        root.appendChild(document.createTextNode(line))
        root.focus()
        placeCaretAtEnd(root)
        captureCaret()
        const payload = readPayload()
        setHasText(payload.plainText.length > 0)
        onContentChange?.({
          hasText: payload.plainText.length > 0,
          plainText: payload.plainText,
        })
      },
      getPayload: readPayload,
    }),
    [captureCaret, onContentChange, readPayload],
  )

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (disabled) {
      event.preventDefault()
      return
    }
    if (isComposingRef.current || event.nativeEvent.isComposing) return

    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      onSubmit()
      return
    }

    // Backspace 位于内联芯片紧后方时，一步精准移除该芯片，兼容各浏览器差异
    if (event.key === 'Backspace') {
      const root = editorRef.current
      const selection = window.getSelection()
      if (root && selection && selection.rangeCount > 0) {
        const range = selection.getRangeAt(0)
        const chipBefore = findQuoteChipBeforeCaret(root, range)
        if (chipBefore) {
          event.preventDefault()
          const id = chipBefore.dataset.quoteId
          const next = chipBefore.nextSibling
          if (
            next &&
            next.nodeType === Node.TEXT_NODE &&
            (next.textContent === ' ' || next.textContent === '\u00A0')
          ) {
            next.remove()
          }
          chipBefore.remove()
          if (id) {
            quoteMapRef.current.delete(id)
            setHoveredQuoteId((curr) => (curr === id ? null : curr))
            onRemoveQuote(id)
          }
          captureCaret()
          notifyContentState()
        }
      }
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLDivElement>) {
    if (disabled) return
    event.preventDefault()
    const text = event.clipboardData.getData('text/plain')
    if (!text) return
    const selection = window.getSelection()
    const root = editorRef.current
    if (!selection || !root) return

    if (selection.rangeCount === 0 || !isRangeInside(selection.getRangeAt(0), root)) {
      placeCaretAtEnd(root)
    }
    const range = selection.getRangeAt(0)
    range.deleteContents()
    const textNode = document.createTextNode(text)
    range.insertNode(textNode)
    range.setStartAfter(textNode)
    range.collapse(true)
    selection.removeAllRanges()
    selection.addRange(range)
    captureCaret()
    notifyContentState()
  }

  function handleClick(event: MouseEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement | null
    const removeBtn = target?.closest<HTMLElement>('[data-quote-remove]')
    if (removeBtn?.dataset.quoteRemove) {
      event.preventDefault()
      event.stopPropagation()
      const id = removeBtn.dataset.quoteRemove
      setHoveredQuoteId((curr) => (curr === id ? null : curr))
      onRemoveQuote(id)
      editorRef.current?.focus()
      return
    }
    const chip = target?.closest<HTMLElement>('[data-quote-id]')
    if (chip?.dataset.quoteId) {
      setHoveredQuoteId((curr) =>
        curr === chip.dataset.quoteId ? null : chip.dataset.quoteId ?? null,
      )
      return
    }
    captureCaret()
  }

  function handleMouseOver(event: MouseEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement | null
    const chip = target?.closest<HTMLElement>('[data-quote-id]')
    if (chip?.dataset.quoteId) {
      if (hideHoverTimerRef.current) {
        clearTimeout(hideHoverTimerRef.current)
        hideHoverTimerRef.current = null
      }
      setHoveredQuoteId(chip.dataset.quoteId)
    }
  }

  function handleMouseOut(event: MouseEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement | null
    const related = event.relatedTarget as HTMLElement | null
    if (
      target?.closest('[data-quote-id]') &&
      !related?.closest('[data-quote-id]') &&
      !related?.closest('[data-quote-preview-popover]')
    ) {
      hideHoverTimerRef.current = setTimeout(() => {
        setHoveredQuoteId(null)
      }, 140)
    }
  }

  const hoveredQuote = hoveredQuoteId
    ? quotes.find((q) => q.id === hoveredQuoteId) ?? null
    : null

  const showPlaceholder = !hasText && quotes.length === 0

  return (
    <div className="relative">
      {/* 悬停或点击内联引用芯片时弹出完整 Markdown 原文预览 */}
      {hoveredQuote ? (
        <div
          data-quote-preview-popover="true"
          onMouseEnter={() => {
            if (hideHoverTimerRef.current) {
              clearTimeout(hideHoverTimerRef.current)
              hideHoverTimerRef.current = null
            }
          }}
          onMouseLeave={() => setHoveredQuoteId(null)}
          className="animate-in fade-in slide-in-from-bottom-1 absolute right-0 bottom-full left-0 z-30 mb-2 rounded-xl border border-[#5A6ACF]/30 bg-white/98 p-3 shadow-[0_10px_28px_rgba(20,21,43,.14)] backdrop-blur-md duration-150 dark:border-[#6366F1]/40 dark:bg-[#161926]/98"
        >
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="rounded-md bg-[#EEF0FF] px-1.5 py-0.5 text-[11px] font-semibold text-[#5A6ACF] dark:bg-[#1E2436] dark:text-[#A5B4FC]">
                {hoveredQuote.section}
              </span>
              <span className="font-mono text-[11px] text-[#8C8FA8]">
                {formatQuoteLineTag(hoveredQuote)} · {hoveredQuote.text.length} 字
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setHoveredQuoteId(null)
                onRemoveQuote(hoveredQuote.id)
              }}
              className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[#8C8FA8] transition-colors hover:bg-[#FEF3F2] hover:text-[#B42318]"
            >
              <X className="size-3" />
              移除引用
            </button>
          </div>
          <pre className="pane-scroll max-h-36 overflow-y-auto rounded-lg border border-[#F1F2F8] bg-[#FAFBFF] px-2.5 py-2 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap text-[#14152B] dark:border-[#23283B] dark:bg-[#0F111A] dark:text-[#E2E8F0]">
            {hoveredQuote.text}
          </pre>
        </div>
      ) : null}

      {showPlaceholder ? (
        <div
          aria-hidden
          className="pointer-events-none absolute top-0.5 right-1 left-1 line-clamp-2 text-[14px] leading-relaxed text-[#8C8FA8] select-none"
        >
          {placeholder}
        </div>
      ) : null}

      <div
        ref={editorRef}
        role="textbox"
        aria-multiline="true"
        aria-label="输入给简历 Agent 的消息"
        aria-disabled={disabled}
        contentEditable={!disabled}
        suppressContentEditableWarning
        onInput={() => {
          captureCaret()
          notifyContentState()
        }}
        onKeyDown={handleKeyDown}
        onKeyUp={captureCaret}
        onMouseUp={captureCaret}
        onBlur={captureCaret}
        onPaste={handlePaste}
        onClick={handleClick}
        onMouseOver={handleMouseOver}
        onMouseOut={handleMouseOut}
        onCompositionStart={() => {
          isComposingRef.current = true
        }}
        onCompositionEnd={() => {
          isComposingRef.current = false
          captureCaret()
          notifyContentState()
        }}
        className={cn(
          'pane-scroll max-h-40 min-h-[54px] w-full overflow-y-auto bg-transparent px-1 py-0.5 text-[14px] leading-[1.75] break-words whitespace-pre-wrap text-[#14152B] focus:outline-none dark:text-[#F1F5F9]',
          disabled && 'cursor-not-allowed opacity-60',
        )}
      />

      <style>{`
        .chat-quote-chip {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          max-width: 100%;
          margin: 1px 4px 1px 0;
          padding: 1px 6px 1px 5px;
          border-radius: 7px;
          border: 1px solid rgba(90, 106, 207, 0.22);
          background: rgba(238, 240, 255, 0.65);
          vertical-align: baseline;
          line-height: 1.45;
          font-size: 13px;
          cursor: pointer;
          user-select: none;
          transition: background-color 120ms ease, border-color 120ms ease;
        }
        .chat-quote-chip:hover {
          background: rgba(238, 240, 255, 0.98);
          border-color: rgba(90, 106, 207, 0.45);
        }
        .chat-quote-chip-icon {
          display: inline-flex;
          align-items: center;
          flex-shrink: 0;
        }
        .chat-quote-chip-label {
          font-weight: 700;
          color: #2A3B7A;
          white-space: nowrap;
          flex-shrink: 0;
        }
        .chat-quote-chip-snippet {
          color: #4F6396;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          min-width: 0;
        }
        .chat-quote-chip-remove {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 15px;
          height: 15px;
          margin-left: 1px;
          border-radius: 9999px;
          color: #7D89B0;
          font-size: 13px;
          line-height: 1;
          flex-shrink: 0;
          cursor: pointer;
          transition: background-color 120ms ease, color 120ms ease;
        }
        .chat-quote-chip-remove:hover {
          background: rgba(180, 35, 24, 0.12);
          color: #B42318;
        }
        .dark .chat-quote-chip {
          border-color: rgba(129, 140, 248, 0.35);
          background: rgba(49, 46, 129, 0.36);
        }
        .dark .chat-quote-chip:hover {
          border-color: rgba(129, 140, 248, 0.6);
          background: rgba(49, 46, 129, 0.52);
        }
        .dark .chat-quote-chip-label {
          color: #C7D2FE;
        }
        .dark .chat-quote-chip-snippet {
          color: #94A3B8;
        }
        .dark .chat-quote-chip-remove {
          color: #94A3B8;
        }
        .dark .chat-quote-chip-remove:hover {
          background: rgba(248, 113, 113, 0.2);
          color: #FCA5A5;
        }
      `}</style>
    </div>
  )
})
