'use client'

import { markdown } from '@codemirror/lang-markdown'
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { tags } from '@lezer/highlight'
import CodeMirror, {
  Compartment,
  EditorState,
  EditorView,
  Prec,
  keymap,
  type ViewUpdate,
} from '@uiw/react-codemirror'
import { MessageSquareQuote } from 'lucide-react'
import { useTheme } from 'next-themes'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  RESUME_ACCENT_PALETTES,
  useAppearanceConfig,
} from '@/lib/appearance-config'
import { detectSectionAtLine } from '@/lib/resume-sections'
import type { SelectedResumeQuote } from '@/lib/types'

function buildHighlightStyle(isDark: boolean, accentColor: string) {
  return HighlightStyle.define([
    {
      tag: [tags.heading1, tags.heading2, tags.heading3, tags.heading],
      color: isDark ? '#818CF8' : accentColor,
      fontWeight: '700',
    },
    {
      tag: tags.strong,
      color: isDark ? '#F8FAFC' : '#14152B',
      fontWeight: '700',
    },
    {
      tag: tags.emphasis,
      color: isDark ? '#CBD5E1' : '#565A78',
      fontStyle: 'italic',
    },
    {
      tag: [tags.link, tags.url],
      color: isDark ? '#A78BFA' : '#8B5CF6',
      textDecoration: 'underline',
    },
    {
      tag: tags.monospace,
      color: isDark ? '#34D399' : '#027A48',
    },
    {
      tag: [
        tags.list,
        tags.meta,
        tags.processingInstruction,
        tags.punctuation,
        tags.contentSeparator,
      ],
      color: isDark ? '#64748B' : '#8C8FA8',
    },
    {
      tag: tags.quote,
      color: isDark ? '#94A3B8' : '#565A78',
      fontStyle: 'italic',
    },
  ])
}

function buildEditorTheme({
  isDark,
  accentColor,
  fontSize,
  lineHeight,
  letterSpacing,
}: {
  isDark: boolean
  accentColor: string
  fontSize: number
  lineHeight: number
  letterSpacing: number
}) {
  return EditorView.theme(
    {
      '&': {
        height: '100%',
        backgroundColor: isDark ? '#111420' : '#FFFFFF',
        color: isDark ? '#E2E8F0' : '#14152B',
        fontSize: `${fontSize}px`,
      },
      '&.cm-focused': {
        outline: 'none',
      },
      '.cm-scroller': {
        overflow: 'auto',
        fontFamily:
          'var(--font-mono), ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
        lineHeight: String(lineHeight),
        letterSpacing: `${letterSpacing}px`,
      },
      '.cm-content': {
        padding: '16px 20px 40px 10px',
        caretColor: isDark ? '#818CF8' : accentColor,
      },
      '.cm-line': {
        padding: '0 4px',
      },
      '.cm-gutters': {
        backgroundColor: isDark ? '#0D101A' : '#FAFBFF',
        color: isDark ? '#64748B' : '#8C8FA8',
        borderRight: isDark ? '1px solid #1E2436' : '1px solid #F1F2F8',
        fontSize: '11.5px',
        minWidth: '40px',
      },
      '.cm-lineNumbers .cm-gutterElement': {
        padding: '0 8px 0 10px',
      },
      '.cm-activeLineGutter': {
        backgroundColor: isDark ? '#1E2436' : '#EEF0FF',
        color: isDark ? '#A5B4FC' : accentColor,
        fontWeight: '600',
      },
      '.cm-activeLine': {
        backgroundColor: isDark
          ? 'rgba(99, 102, 241, 0.12)'
          : 'rgba(238, 240, 255, 0.42)',
      },
      '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection':
        {
          backgroundColor: isDark
            ? 'rgba(129, 140, 248, 0.25) !important'
            : 'rgba(90, 106, 207, 0.16) !important',
        },
      '.cm-cursor, .cm-dropCursor': {
        borderLeftColor: isDark ? '#818CF8' : accentColor,
        borderLeftWidth: '2px',
      },
      '.cm-placeholder': {
        color: isDark ? '#64748B' : '#8C8FA8',
        lineHeight: String(lineHeight),
        whiteSpace: 'pre-wrap',
      },
      '.cm-foldPlaceholder': {
        backgroundColor: isDark ? '#1E2436' : '#EEF0FF',
        border: isDark ? '1px solid #2E364F' : '1px solid #E7E9F3',
        color: isDark ? '#A5B4FC' : accentColor,
        borderRadius: '4px',
        padding: '0 6px',
        margin: '0 4px',
      },
    },
    { dark: isDark },
  )
}

const PLACEHOLDER_TEXT = `文首直接写姓名和联系方式（无需加 ## 标题），然后按二级标题组织章节：

张三
138-0000-0000 | zhangsan@example.com | 深圳

## 个人总结
...

## 工作经历
...

## 项目经历
...

## 教育经历
...

## 技能
...`

type FloatingSelectionState = {
  quote: SelectedResumeQuote
  top: number
  left: number
}

function extractSelectionQuote(view: EditorView): SelectedResumeQuote | null {
  const { main } = view.state.selection
  if (main.empty) return null
  const text = view.state.sliceDoc(main.from, main.to)
  if (!text.trim()) return null

  const startLine = view.state.doc.lineAt(main.from).number
  const endLine = view.state.doc.lineAt(Math.max(main.from, main.to - 1)).number
  const section = detectSectionAtLine(view.state.doc.toString(), startLine)

  return {
    id: `${startLine}-${endLine}-${text.length}-${crypto.randomUUID().slice(0, 6)}`,
    text,
    startLine,
    endLine,
    section,
  }
}

export function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') return false
  return /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent)
}

export function MarkdownSourceEditor({
  value,
  onChange,
  readOnly = false,
  onQuoteToChat,
  onSelectionChange,
}: {
  value: string
  onChange: (next: string) => void
  readOnly?: boolean
  onQuoteToChat?: (quote: SelectedResumeQuote) => void
  onSelectionChange?: (quote: SelectedResumeQuote | null) => void
}) {
  const appearance = useAppearanceConfig()
  const { resolvedTheme } = useTheme()
  const containerRef = useRef<HTMLDivElement>(null)
  const isPointerDownRef = useRef(false)
  const [interactiveCompartment] = useState(() => new Compartment())
  const [editorView, setEditorView] = useState<EditorView | null>(null)
  const [floating, setFloating] = useState<FloatingSelectionState | null>(null)
  const [isMac] = useState(isMacPlatform)

  const syncSelectionOverlay = useCallback(
    (view: EditorView | null, hidePill = false) => {
      if (!view) {
        setFloating(null)
        onSelectionChange?.(null)
        return
      }
      const quote = extractSelectionQuote(view)
      onSelectionChange?.(quote)

      if (!quote || hidePill) {
        setFloating(null)
        return
      }

      const container = containerRef.current
      if (!container) {
        setFloating(null)
        return
      }

      const { main } = view.state.selection
      const startCoords = view.coordsAtPos(main.from)
      const endCoords = view.coordsAtPos(Math.max(main.from, main.to - 1))
      if (!startCoords || !endCoords) {
        setFloating(null)
        return
      }

      const rect = container.getBoundingClientRect()
      // Hide floating pill if selection is scrolled completely out of visible area
      if (endCoords.bottom < rect.top || startCoords.top > rect.bottom) {
        setFloating(null)
        return
      }

      const pillWidth = 250
      const pillHeight = 36
      const aboveTop = startCoords.top - rect.top - pillHeight - 8
      const belowTop = endCoords.bottom - rect.top + 8
      const rawTop = aboveTop >= 8 ? aboveTop : belowTop
      const top = Math.min(
        Math.max(8, rawTop),
        Math.max(8, rect.height - pillHeight - 8),
      )

      const rawLeft = startCoords.left - rect.left
      const left = Math.min(
        Math.max(10, rawLeft),
        Math.max(10, rect.width - pillWidth - 10),
      )

      setFloating({ quote, top, left })
    },
    [onSelectionChange],
  )

  useEffect(() => {
    return () => {
      onSelectionChange?.(null)
    }
  }, [onSelectionChange])

  const isDark =
    appearance.editorTheme === 'auto'
      ? resolvedTheme === 'dark'
      : appearance.editorTheme === 'dark'

  const accentColor = RESUME_ACCENT_PALETTES[appearance.accentTheme].primary

  const extensions = useMemo(() => {
    const list = [
      interactiveCompartment.of([]),
      EditorState.readOnly.of(readOnly),
      EditorView.editable.of(!readOnly),
      markdown(),
      buildEditorTheme({
        isDark,
        accentColor,
        fontSize: appearance.editorFontSize,
        lineHeight: appearance.editorLineHeight,
        letterSpacing: appearance.editorLetterSpacing,
      }),
      syntaxHighlighting(buildHighlightStyle(isDark, accentColor)),
    ]
    if (appearance.editorWordWrap) {
      list.push(EditorView.lineWrapping)
    }
    return list
  }, [
    interactiveCompartment,
    readOnly,
    isDark,
    accentColor,
    appearance.editorFontSize,
    appearance.editorLineHeight,
    appearance.editorLetterSpacing,
    appearance.editorWordWrap,
  ])

  useEffect(() => {
    if (!editorView) return

    const triggerQuote = (view: EditorView): boolean => {
      if (!onQuoteToChat) return false
      const quote = extractSelectionQuote(view)
      if (!quote) return false
      onQuoteToChat(quote)
      setFloating(null)
      return true
    }

    const selectionKeymap = Prec.highest(
      keymap.of([
        { key: 'Mod-i', run: triggerQuote },
        { key: 'Mod-l', run: triggerQuote },
        { key: 'Mod-Shift-l', run: triggerQuote },
      ]),
    )

    const selectionListener = EditorView.updateListener.of(
      (update: ViewUpdate) => {
        if (
          update.selectionSet ||
          update.docChanged ||
          update.geometryChanged
        ) {
          syncSelectionOverlay(update.view, isPointerDownRef.current)
        }
      },
    )

    const scrollHandler = EditorView.domEventHandlers({
      scroll: (_event, view) => {
        syncSelectionOverlay(view, isPointerDownRef.current)
      },
    })

    editorView.dispatch({
      effects: interactiveCompartment.reconfigure([
        selectionKeymap,
        selectionListener,
        scrollHandler,
      ]),
    })
  }, [
    editorView,
    extensions,
    interactiveCompartment,
    onQuoteToChat,
    syncSelectionOverlay,
  ])

  useEffect(() => {
    if (!editorView) return
    function handleWindowPointerUp() {
      if (!isPointerDownRef.current) return
      isPointerDownRef.current = false
      requestAnimationFrame(() => {
        syncSelectionOverlay(editorView, false)
      })
    }
    window.addEventListener('pointerup', handleWindowPointerUp)
    window.addEventListener('pointercancel', handleWindowPointerUp)
    return () => {
      window.removeEventListener('pointerup', handleWindowPointerUp)
      window.removeEventListener('pointercancel', handleWindowPointerUp)
    }
  }, [editorView, syncSelectionOverlay])

  const shortcutLabel = isMac ? '⌘I' : 'Ctrl+I'

  return (
    <div
      ref={containerRef}
      onPointerDown={() => {
        isPointerDownRef.current = true
        setFloating(null)
      }}
      className="relative flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      <CodeMirror
        value={value}
        onChange={onChange}
        onCreateEditor={setEditorView}
        height="100%"
        theme="none"
        placeholder={PLACEHOLDER_TEXT}
        extensions={extensions}
        basicSetup={{
          lineNumbers: appearance.editorLineNumbers,
          foldGutter: appearance.editorLineNumbers,
          highlightActiveLine: true,
          highlightActiveLineGutter: true,
          history: true,
          bracketMatching: true,
          closeBrackets: true,
          searchKeymap: true,
          autocompletion: false,
        }}
        className="pane-scroll pane-scroll-surface h-full flex-1 overflow-hidden [&_.cm-editor]:h-full"
      />

      {floating && onQuoteToChat ? (
        <div
          style={{ top: floating.top, left: floating.left }}
          className="animate-in fade-in zoom-in-95 absolute z-30 flex items-center gap-1.5 rounded-xl border border-[#5A6ACF]/35 bg-white/95 p-1 shadow-[0_8px_24px_rgba(20,21,43,.14)] backdrop-blur-sm duration-150 dark:border-[#6366F1]/40 dark:bg-[#161926]/95"
        >
          <span className="rounded-lg bg-[#F6F7FB] px-2 py-1 font-mono text-[11px] font-medium text-[#565A78] dark:bg-[#1E2436] dark:text-[#94A3B8]">
            {floating.quote.section} · L{floating.quote.startLine}
            {floating.quote.endLine > floating.quote.startLine
              ? `-${floating.quote.endLine}`
              : ''}
          </span>
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              onQuoteToChat(floating.quote)
              setFloating(null)
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#5A6ACF] px-2.5 py-1 text-[12px] font-semibold text-white transition-colors hover:bg-[#4f5dbb]"
          >
            <MessageSquareQuote className="size-3.5" />
            <span>引用到对话</span>
            <kbd className="rounded bg-white/20 px-1 py-0.2 font-mono text-[10px] font-medium text-white">
              {shortcutLabel}
            </kbd>
          </button>
        </div>
      ) : null}
    </div>
  )
}
