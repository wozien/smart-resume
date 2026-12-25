'use client'

import { Code2, FileText, Loader2, Minimize2, Sparkles } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
  InlineAskToolbar,
  SectionHoverActions,
} from '@/components/inline-ask-toolbar'
import {
  PREVIEW_FONT_FAMILIES,
  PREVIEW_LETTER_SPACINGS,
  PREVIEW_SECTION_GAPS,
  RESUME_ACCENT_PALETTES,
  useAppearanceConfig,
} from '@/lib/appearance-config'
import { NAMED_SECTIONS, type TemplateId } from '@/lib/constants'
import type {
  SectionCopilotAction,
  StreamingDraftState,
} from '@/lib/resume-copilot'
import {
  PREAMBLE_TARGET,
  parseResumeBody,
  resolvePreviewSelectionInMarkdown,
} from '@/lib/resume-sections'
import type { SelectedResumeQuote } from '@/lib/types'
import { cn } from '@/lib/utils'

function Md({ children }: { children: string }) {
  return (
    <div className="preview-md text-[#14152B]">
      <Markdown remarkPlugins={[remarkGfm]}>{children}</Markdown>
    </div>
  )
}

function Section({
  title,
  children,
  compactActions = false,
  copilotEnabled = false,
  copilotDisabled = false,
  onSectionAction,
}: {
  title: string
  children?: string
  compactActions?: boolean
  copilotEnabled?: boolean
  copilotDisabled?: boolean
  onSectionAction?: (sectionTitle: string, action: SectionCopilotAction) => void
}) {
  if (!children?.trim()) return null
  return (
    <section
      data-section-title={title}
      className="preview-section group/section relative rounded-xl transition-colors"
    >
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5 border-b border-[#E7E9F3] pb-1">
        <h2 className="preview-section-heading font-bold tracking-wide">
          {title}
        </h2>
        {copilotEnabled && onSectionAction ? (
          <SectionHoverActions
            sectionTitle={title}
            compact={compactActions}
            disabled={copilotDisabled}
            onSelectAction={onSectionAction}
            className="opacity-0 transition-opacity duration-150 group-hover/section:opacity-100 focus-within:opacity-100"
          />
        ) : null}
      </div>
      <Md>{children}</Md>
    </section>
  )
}

function HeaderBlock({ preamble }: { preamble: string }) {
  if (!preamble.trim()) return null
  return (
    <header
      data-section-title={PREAMBLE_TARGET}
      className="mb-5 border-b border-[#F1F2F8] pb-4 text-center"
    >
      <Md>{preamble}</Md>
    </header>
  )
}

function PreviewBody({
  body,
  templateId,
  copilotEnabled,
  copilotDisabled,
  onSectionAction,
}: {
  body: string
  templateId: TemplateId
  copilotEnabled: boolean
  copilotDisabled: boolean
  onSectionAction?: (sectionTitle: string, action: SectionCopilotAction) => void
}) {
  const parsed = parseResumeBody(body)
  const extras = parsed.unrecognized.map((item) => (
    <Section
      key={item.title}
      title={item.title}
      copilotEnabled={copilotEnabled}
      copilotDisabled={copilotDisabled}
      onSectionAction={onSectionAction}
    >
      {item.body}
    </Section>
  ))

  if (templateId === 'double') {
    return (
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-[1fr_170px]">
        <div>
          <HeaderBlock preamble={parsed.preamble} />
          <Section
            title="个人总结"
            copilotEnabled={copilotEnabled}
            copilotDisabled={copilotDisabled}
            onSectionAction={onSectionAction}
          >
            {parsed.named['个人总结']}
          </Section>
          <Section
            title="工作经历"
            copilotEnabled={copilotEnabled}
            copilotDisabled={copilotDisabled}
            onSectionAction={onSectionAction}
          >
            {parsed.named['工作经历']}
          </Section>
          <Section
            title="教育经历"
            copilotEnabled={copilotEnabled}
            copilotDisabled={copilotDisabled}
            onSectionAction={onSectionAction}
          >
            {parsed.named['教育经历']}
          </Section>
          <Section
            title="项目经历"
            copilotEnabled={copilotEnabled}
            copilotDisabled={copilotDisabled}
            onSectionAction={onSectionAction}
          >
            {parsed.named['项目经历']}
          </Section>
          {extras}
        </div>
        <aside className="border-t border-[#E7E9F3] pt-4 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-4">
          <Section
            title="技能"
            compactActions
            copilotEnabled={copilotEnabled}
            copilotDisabled={copilotDisabled}
            onSectionAction={onSectionAction}
          >
            {parsed.named['技能']}
          </Section>
        </aside>
      </div>
    )
  }

  return (
    <div>
      <HeaderBlock preamble={parsed.preamble} />
      {NAMED_SECTIONS.map((name) => (
        <Section
          key={name}
          title={name}
          copilotEnabled={copilotEnabled}
          copilotDisabled={copilotDisabled}
          onSectionAction={onSectionAction}
        >
          {parsed.named[name]}
        </Section>
      ))}
      {extras}
    </div>
  )
}

type FloatingSelection = {
  quote: SelectedResumeQuote
  top: number
  left: number
}

function findSectionTitleFromNode(node: Node | null): string | null {
  let current: Node | null = node
  while (current) {
    if (current instanceof HTMLElement && current.dataset.sectionTitle) {
      return current.dataset.sectionTitle
    }
    current = current.parentNode
  }
  return null
}

function isNodeInsideToolbar(node: Node | null): boolean {
  let current: Node | null = node
  while (current) {
    if (
      current instanceof HTMLElement &&
      (current.dataset.inlineAskToolbar === 'true' ||
        current.dataset.sectionToolbar === 'true')
    ) {
      return true
    }
    current = current.parentNode
  }
  return false
}

// A4 印刷可打印区域高宽比：(841.89 - 92) / (595.28 - 92) ≈ 1.49
const A4_PRINTABLE_RATIO = 1.49
// 右栏拖窄时网页字号不会同步缩小，用最小参考宽避免误报超页
const MIN_A4_MEASURE_WIDTH = 580

export function ResumePreview({
  body,
  templateId,
  aiSyncing = false,
  streamingDraft = null,
  copilotDisabled = false,
  onSwitchToSource,
  onSectionAction,
  onInlineAskAction,
  onQuoteToChat,
  onCompressToOnePage,
}: {
  body: string
  templateId: TemplateId
  aiSyncing?: boolean
  streamingDraft?: StreamingDraftState | null
  copilotDisabled?: boolean
  onSwitchToSource?: () => void
  onSectionAction?: (sectionTitle: string, action: SectionCopilotAction) => void
  onInlineAskAction?: (quote: SelectedResumeQuote, instruction: string) => void
  onQuoteToChat?: (quote: SelectedResumeQuote) => void
  onCompressToOnePage?: (estimatedPages: number) => void
}) {
  const appearance = useAppearanceConfig()
  const accent = RESUME_ACCENT_PALETTES[appearance.accentTheme]
  const fontFamily = PREVIEW_FONT_FAMILIES[appearance.previewFontFamily].css
  const letterSpacing =
    PREVIEW_LETTER_SPACINGS[appearance.previewLetterSpacing].css
  const sectionGapPx = PREVIEW_SECTION_GAPS[appearance.previewSectionGap].px

  const cardRef = useRef<HTMLDivElement>(null)
  const previewBodyRef = useRef<HTMLDivElement>(null)
  const customOpenRef = useRef(false)
  const [floating, setFloating] = useState<FloatingSelection | null>(null)
  const [customOpen, setCustomOpen] = useState(false)
  const [sheetMetrics, setSheetMetrics] = useState<{
    width: number
    height: number
  } | null>(null)

  const isStreamingPreview = Boolean(streamingDraft)
  const displayedBody = streamingDraft ? streamingDraft.body : body
  const copilotEnabled =
    !isStreamingPreview && !aiSyncing && Boolean(displayedBody.trim())

  const hasBodyContent = displayedBody.trim().length > 0

  // 实时监测预览正文区域的渲染宽高，估算 A4 纸张页数并计算分页虚线位置
  useEffect(() => {
    const el = previewBodyRef.current
    if (!el || !hasBodyContent) return
    const measure = () => {
      const rect = el.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) {
        setSheetMetrics({ width: rect.width, height: rect.height })
      }
    }
    const frame = requestAnimationFrame(measure)
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [
    hasBodyContent,
    displayedBody,
    templateId,
    appearance.previewFontFamily,
    appearance.previewFontSize,
    appearance.previewLineHeight,
    appearance.previewLetterSpacing,
    appearance.previewSectionGap,
  ])

  const activeSheetMetrics = hasBodyContent ? sheetMetrics : null
  const pageHeightPx = activeSheetMetrics
    ? Math.round(
        Math.max(activeSheetMetrics.width, MIN_A4_MEASURE_WIDTH) *
          A4_PRINTABLE_RATIO,
      )
    : 0
  const rawPages =
    activeSheetMetrics && pageHeightPx > 0
      ? activeSheetMetrics.height / pageHeightPx
      : 0
  const estimatedPages =
    rawPages > 0 ? Math.max(0.1, Number(rawPages.toFixed(1))) : null
  // 预留 2% 容差，避免刚好贴近 1 页底部时误报超页
  const exceedsOnePage = rawPages > 1.02
  const pageBreakOffsets =
    activeSheetMetrics && pageHeightPx > 0 && exceedsOnePage
      ? Array.from(
          {
            length: Math.min(
              8,
              Math.floor((activeSheetMetrics.height - 16) / pageHeightPx),
            ),
          },
          (_, idx) => (idx + 1) * pageHeightPx,
        )
      : []

  const closeFloating = useCallback(() => {
    customOpenRef.current = false
    setCustomOpen(false)
    setFloating(null)
  }, [])

  const handleCustomOpenChange = useCallback((open: boolean) => {
    customOpenRef.current = open
    setCustomOpen(open)
  }, [])

  const capturePreviewSelection = useCallback(() => {
    if (!copilotEnabled || !onInlineAskAction) return
    if (customOpenRef.current) return

    const selection = window.getSelection()
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
      setFloating(null)
      return
    }

    const bodyEl = previewBodyRef.current
    const cardEl = cardRef.current
    if (!bodyEl || !cardEl) return

    const { anchorNode, focusNode } = selection
    if (
      !anchorNode ||
      !focusNode ||
      !bodyEl.contains(anchorNode) ||
      !bodyEl.contains(focusNode) ||
      isNodeInsideToolbar(anchorNode) ||
      isNodeInsideToolbar(focusNode)
    ) {
      return
    }

    const selectedText = selection.toString().trim()
    if (selectedText.length < 2) {
      setFloating(null)
      return
    }

    const range = selection.getRangeAt(0)
    const rangeRect = range.getBoundingClientRect()
    if (rangeRect.width === 0 && rangeRect.height === 0) {
      setFloating(null)
      return
    }

    const sectionHint =
      findSectionTitleFromNode(range.startContainer) ??
      findSectionTitleFromNode(range.commonAncestorContainer)
    const resolved = resolvePreviewSelectionInMarkdown(
      body,
      selectedText,
      sectionHint,
    )

    const cardRect = cardEl.getBoundingClientRect()
    const toolbarWidth = 420
    const toolbarHeight = 42
    const aboveTop = rangeRect.top - cardRect.top - toolbarHeight - 10
    const belowTop = rangeRect.bottom - cardRect.top + 10
    const top = aboveTop >= 8 ? aboveTop : belowTop
    const rawLeft = rangeRect.left - cardRect.left
    const left = Math.min(
      Math.max(10, rawLeft),
      Math.max(10, cardRect.width - toolbarWidth - 10),
    )

    setFloating({
      quote: {
        id: `preview-${resolved.startLine}-${resolved.endLine}-${resolved.text.length}-${crypto.randomUUID().slice(0, 6)}`,
        section: resolved.section,
        startLine: resolved.startLine,
        endLine: resolved.endLine,
        text: resolved.text,
      },
      top,
      left,
    })
  }, [body, copilotEnabled, onInlineAskAction])

  useEffect(() => {
    function handleSelectionChange() {
      if (customOpenRef.current) return
      const selection = window.getSelection()
      if (!selection || selection.isCollapsed || !selection.toString().trim()) {
        setFloating(null)
      }
    }
    document.addEventListener('selectionchange', handleSelectionChange)
    return () => {
      document.removeEventListener('selectionchange', handleSelectionChange)
    }
  }, [])

  const streamingLabel = streamingDraft
    ? streamingDraft.targetSection
      ? `AI 正在撰写「${streamingDraft.targetSection}」预览`
      : 'AI 正在撰写预览'
    : null

  let inner: ReactNode
  if (!displayedBody.trim()) {
    inner = (
      <div className="flex min-h-[420px] flex-col items-center justify-center px-6 py-12 text-center">
        <div className="mb-3 flex size-11 items-center justify-center rounded-2xl bg-[#F6F7FB] text-[#8C8FA8]">
          <FileText className="size-5" />
        </div>
        <p className="text-[14px] font-semibold text-[#14152B]">
          简历正文暂为空
        </p>
        <p className="mt-1 max-w-xs text-[12px] leading-relaxed text-[#8C8FA8]">
          在左侧与简历 Agent 对话生成完整内容，或切换到「源码」模式直接编写 Markdown。
        </p>
        {onSwitchToSource ? (
          <button
            type="button"
            onClick={onSwitchToSource}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-[#E7E9F3] bg-[#F6F7FB] px-3.5 py-2 text-[12px] font-semibold text-[#565A78] transition-colors hover:bg-[#EEF0FF] hover:text-[#5A6ACF]"
          >
            <Code2 className="size-3.5" />
            切换到 Markdown 源码编写
          </button>
        ) : null}
      </div>
    )
  } else {
    inner = (
      <div
        ref={previewBodyRef}
        onMouseUp={() => requestAnimationFrame(capturePreviewSelection)}
        onKeyUp={() => requestAnimationFrame(capturePreviewSelection)}
        className="relative"
      >
        <PreviewBody
          body={displayedBody}
          templateId={templateId}
          copilotEnabled={copilotEnabled}
          copilotDisabled={copilotDisabled}
          onSectionAction={onSectionAction}
        />

        {/* A4 分页虚线提示叠加层（不阻挡文字划选与点击） */}
        {pageBreakOffsets.map((offsetTop, index) => (
          <div
            key={offsetTop}
            aria-hidden
            style={{ top: offsetTop }}
            className="pointer-events-none absolute right-0 left-0 z-10 flex items-center"
          >
            <div className="h-px flex-1 border-t border-dashed border-[#F79009]/70" />
            <span className="mx-2 rounded-full border border-[#F79009]/40 bg-[#FFFAEB] px-2 py-0.5 text-[10px] font-semibold text-[#B54708] shadow-2xs dark:border-[#9A3412] dark:bg-[#431407] dark:text-[#FDBA74]">
              第 {index + 1} 页结束 · A4 分页线
            </span>
            <div className="h-px flex-1 border-t border-dashed border-[#F79009]/70" />
          </div>
        ))}

        {isStreamingPreview ? (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-dashed border-[#5A6ACF]/35 bg-[#EEF0FF]/55 px-3 py-2 text-[12px] font-medium text-[#5A6ACF] dark:border-[#6366F1]/40 dark:bg-[#1E2436] dark:text-[#A5B4FC]">
            <Loader2 className="size-3.5 shrink-0 animate-spin" />
            <span>正在持续写入内容，完成后将自动切换至 Diff 变更对比确认…</span>
          </div>
        ) : null}
      </div>
    )
  }

  return (
    <div
      ref={cardRef}
      style={
        {
          '--resume-accent': accent.primary,
          '--resume-font': fontFamily,
          '--resume-font-size': `${appearance.previewFontSize}px`,
          '--resume-line-height': String(appearance.previewLineHeight),
          '--resume-letter-spacing': letterSpacing,
          '--resume-section-gap': `${sectionGapPx}px`,
        } as CSSProperties
      }
      className={cn(
        'relative mx-auto min-h-[640px] w-full max-w-[740px] rounded-2xl border bg-white p-6 shadow-[0_2px_8px_rgba(20,21,43,.05),0_12px_28px_rgba(20,21,43,.04)] transition-all sm:p-8',
        aiSyncing || isStreamingPreview
          ? 'border-[#5A6ACF]/50 ring-2 ring-[#5A6ACF]/15'
          : 'border-[#E7E9F3]',
      )}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              'size-2 rounded-full',
              isStreamingPreview && 'animate-pulse',
            )}
            style={{ backgroundColor: accent.primary }}
          />
          <p className="text-[11px] font-bold tracking-[0.08em] text-[#8C8FA8] uppercase">
            {templateId === 'double' ? '双栏排版预览' : '单栏排版预览'}
          </p>
          {estimatedPages !== null ? (
            <span
              className={cn(
                'inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[10.5px] font-semibold',
                exceedsOnePage
                  ? 'border-[#F79009]/35 bg-[#FFFAEB] text-[#B54708] dark:border-[#9A3412] dark:bg-[#431407] dark:text-[#FDBA74]'
                  : 'border-[#A6F4C5] bg-[#ECFDF3] text-[#027A48] dark:border-[#166534] dark:bg-[#052E16] dark:text-[#86EFAC]',
              )}
            >
              A4 · 当前约 {estimatedPages.toFixed(1)} 页
            </span>
          ) : null}
        </div>

        {isStreamingPreview && streamingLabel ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF0FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#5A6ACF] dark:bg-[#1E2436] dark:text-[#A5B4FC]">
            <Sparkles className="size-3 animate-pulse" />
            <span>{streamingLabel}</span>
            {streamingDraft && streamingDraft.charCount > 0 ? (
              <span className="font-mono text-[10.5px] opacity-80">
                · {streamingDraft.charCount} 字
              </span>
            ) : null}
          </span>
        ) : aiSyncing ? (
          <span className="inline-flex animate-pulse items-center gap-1 text-[11px] font-semibold text-[#5A6ACF]">
            <Sparkles className="size-3" />
            正在生成 AI 变更提案…
          </span>
        ) : copilotEnabled && onSectionAction ? (
          <span className="hidden text-[11px] text-[#8C8FA8] sm:inline">
            悬停章节可快捷润色 · 划选文字可定向微调
          </span>
        ) : null}
      </div>

      {/* 超出 A4 一页纸时展示一键智能压缩引导条 */}
      {exceedsOnePage &&
      estimatedPages !== null &&
      copilotEnabled &&
      onCompressToOnePage ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F79009]/30 bg-[#FFFAEB]/80 px-3 py-2 text-[12px] text-[#B54708] dark:border-[#9A3412] dark:bg-[#431407]/60 dark:text-[#FDBA74]">
          <span>
            当前内容按 A4 排版约占 <strong>{estimatedPages.toFixed(1)} 页</strong>，超出常见一页纸投递建议
          </span>
          <button
            type="button"
            disabled={copilotDisabled}
            onClick={() => onCompressToOnePage(estimatedPages)}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#5A6ACF] px-2.5 py-1 text-[11.5px] font-semibold text-white transition-colors hover:bg-[#4f5dbb] disabled:opacity-45"
          >
            <Minimize2 className="size-3" />
            <span>帮我智能压缩到 1 页内</span>
          </button>
        </div>
      ) : null}

      {inner}

      {copilotEnabled && floating && onInlineAskAction ? (
        <InlineAskToolbar
          quote={floating.quote}
          top={floating.top}
          left={floating.left}
          disabled={copilotDisabled}
          customOpen={customOpen}
          onCustomOpenChange={handleCustomOpenChange}
          onQuickAction={onInlineAskAction}
          onQuoteToChat={onQuoteToChat}
          onClose={closeFloating}
        />
      ) : null}

      <style>{`
        .preview-section {
          margin-bottom: var(--resume-section-gap, 18px);
        }
        .preview-section-heading {
          color: var(--resume-accent, #5A6ACF);
          font-size: var(--resume-font-size, 13px);
          font-family: var(--resume-font);
          letter-spacing: var(--resume-letter-spacing, 0em);
        }
        .preview-md {
          font-family: var(--resume-font);
          font-size: var(--resume-font-size, 13px);
          line-height: var(--resume-line-height, 1.65);
          letter-spacing: var(--resume-letter-spacing, 0em);
        }
        .preview-md h1, .preview-md h2, .preview-md h3 { font-weight: 700; margin: 0.2em 0; }
        .preview-md p { margin: 0.35em 0; }
        .preview-md ul, .preview-md ol { margin: 0.35em 0 0.35em 1.2em; }
        .preview-md ul { list-style-type: disc; }
        .preview-md ol { list-style-type: decimal; }
        .preview-md a { color: var(--resume-accent, #5A6ACF); }
      `}</style>
    </div>
  )
}
