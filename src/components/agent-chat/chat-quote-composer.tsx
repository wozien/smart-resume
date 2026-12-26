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
import {
  buildQuoteChipElement,
  findQuoteChipBeforeCaret,
  formatQuoteLineTag,
  isRangeInside,
  placeCaretAfterNode,
  placeCaretAtEnd,
  readComposerPayload,
  summarizeQuoteText,
  type ComposerPayload,
} from './quote-composer-dom'
import './quote-composer.css'

export type { ComposerPayload }

export type ChatQuoteComposerHandle = {
  focus: () => void
  clear: () => void
  setText: (text: string) => void
  appendLine: (line: string) => void
  getPayload: () => ComposerPayload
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

  const readPayload = useCallback(
    () => readComposerPayload(editorRef.current, quoteMapRef.current),
    [],
  )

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

    if (
      selection.rangeCount === 0 ||
      !isRangeInside(selection.getRangeAt(0), root)
    ) {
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
    </div>
  )
})
