'use client'

import {
  ArrowUp,
  BarChart3,
  MessageSquareQuote,
  Minimize2,
  PenLine,
  Sparkles,
  Stethoscope,
  Target,
  X,
  Zap,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  INLINE_ASK_ACTIONS,
  SECTION_COPILOT_ACTIONS,
  type InlineAskActionId,
  type SectionCopilotAction,
  type SectionCopilotActionId,
} from '@/lib/resume-copilot'
import type { SelectedResumeQuote } from '@/lib/types'
import { cn } from '@/lib/utils'

const INLINE_ACTION_ICONS: Record<InlineAskActionId, typeof Zap> = {
  verb: Zap,
  quantify: BarChart3,
  shorten: Minimize2,
}

const SECTION_ACTION_ICONS: Record<SectionCopilotActionId, typeof Sparkles> = {
  diagnose: Stethoscope,
  star: Sparkles,
  concise: Minimize2,
  jd: Target,
}

export function InlineAskToolbar({
  quote,
  top,
  left,
  disabled = false,
  shortcutLabel,
  customOpen,
  onCustomOpenChange,
  onQuickAction,
  onQuoteToChat,
  onClose,
}: {
  quote: SelectedResumeQuote
  top: number
  left: number
  disabled?: boolean
  shortcutLabel?: string
  customOpen: boolean
  onCustomOpenChange: (open: boolean) => void
  onQuickAction: (quote: SelectedResumeQuote, instruction: string) => void
  onQuoteToChat?: (quote: SelectedResumeQuote) => void
  onClose: () => void
}) {
  const [customDraft, setCustomDraft] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (customOpen) {
      requestAnimationFrame(() => inputRef.current?.focus())
    }
  }, [customOpen])

  useEffect(() => {
    function handleOutsidePointerDown(event: PointerEvent) {
      if (!rootRef.current) return
      if (!rootRef.current.contains(event.target as Node)) {
        onClose()
      }
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    document.addEventListener('pointerdown', handleOutsidePointerDown)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointerDown)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [onClose])

  function submitCustom() {
    const trimmed = customDraft.trim()
    if (!trimmed || disabled) return
    onQuickAction(quote, trimmed)
    setCustomDraft('')
    onClose()
  }

  const lineLabel =
    quote.startLine === quote.endLine
      ? `L${quote.startLine}`
      : `L${quote.startLine}-${quote.endLine}`

  return (
    <div
      ref={rootRef}
      data-inline-ask-toolbar="true"
      style={{ top, left }}
      onPointerDown={(event) => event.stopPropagation()}
      className="animate-in fade-in zoom-in-95 absolute z-30 flex max-w-[calc(100%-20px)] flex-col gap-1.5 rounded-xl border border-[#5A6ACF]/35 bg-white/95 p-1.5 shadow-[0_10px_28px_rgba(20,21,43,.16)] backdrop-blur-md duration-150 dark:border-[#6366F1]/45 dark:bg-[#161926]/95"
    >
      <div className="flex flex-wrap items-center gap-1">
        <span className="rounded-lg bg-[#F6F7FB] px-2 py-1 font-mono text-[10.5px] font-medium text-[#565A78] dark:bg-[#1E2436] dark:text-[#94A3B8]">
          {quote.section} · {lineLabel}
        </span>

        {INLINE_ASK_ACTIONS.map((action) => {
          const Icon = INLINE_ACTION_ICONS[action.id]
          return (
            <button
              key={action.id}
              type="button"
              disabled={disabled}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                onQuickAction(quote, action.instruction)
                onClose()
              }}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-semibold text-[#14152B] transition-colors hover:bg-[#EEF0FF] hover:text-[#5A6ACF] disabled:opacity-45 dark:text-[#E2E8F0] dark:hover:bg-[#1E2436] dark:hover:text-[#A5B4FC]"
            >
              <Icon className="size-3 text-[#5A6ACF]" />
              <span>{action.label}</span>
            </button>
          )
        })}

        <button
          type="button"
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onCustomOpenChange(!customOpen)}
          className={cn(
            'inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-semibold transition-colors disabled:opacity-45',
            customOpen
              ? 'bg-[#5A6ACF] text-white'
              : 'bg-[#EEF0FF] text-[#5A6ACF] hover:bg-[#5A6ACF] hover:text-white',
          )}
        >
          <PenLine className="size-3" />
          <span>自定义指令</span>
        </button>

        {onQuoteToChat ? (
          <button
            type="button"
            title={`引用到对话输入框${shortcutLabel ? ` (${shortcutLabel})` : ''}`}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              onQuoteToChat(quote)
              onClose()
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-[#E7E9F3] bg-white px-2 py-1 text-[11px] font-medium text-[#565A78] transition-colors hover:border-[#5A6ACF]/40 hover:bg-[#EEF0FF] hover:text-[#5A6ACF] dark:border-[#23283B] dark:bg-[#121521] dark:text-[#94A3B8]"
          >
            <MessageSquareQuote className="size-3" />
            <span>引用</span>
          </button>
        ) : null}
      </div>

      {customOpen ? (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            submitCustom()
          }}
          className="flex items-center gap-1.5 border-t border-[#F1F2F8] pt-1.5 dark:border-[#23283B]"
        >
          <input
            ref={inputRef}
            type="text"
            value={customDraft}
            disabled={disabled}
            onChange={(event) => setCustomDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.stopPropagation()
                onCustomOpenChange(false)
              }
            }}
            placeholder="输入微调指令，如“突出高并发与性能优化”…"
            className="h-7 min-w-[220px] flex-1 rounded-lg border border-[#E7E9F3] bg-[#FAFBFF] px-2.5 text-[12px] text-[#14152B] outline-none placeholder:text-[#8C8FA8] focus:border-[#5A6ACF] dark:border-[#23283B] dark:bg-[#0F111A] dark:text-[#F1F5F9]"
          />
          <button
            type="submit"
            disabled={disabled || !customDraft.trim()}
            aria-label="发送微调指令"
            className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[#5A6ACF] text-white transition-colors hover:bg-[#4f5dbb] disabled:bg-[#EEF0F5] disabled:text-[#8C8FA8]"
          >
            <ArrowUp className="size-3.5" />
          </button>
          <button
            type="button"
            aria-label="关闭微调输入"
            onClick={onClose}
            className="flex size-7 shrink-0 items-center justify-center rounded-lg text-[#8C8FA8] transition-colors hover:bg-[#F6F7FB] hover:text-[#14152B] dark:hover:bg-[#1E2436]"
          >
            <X className="size-3.5" />
          </button>
        </form>
      ) : null}
    </div>
  )
}

export function SectionHoverActions({
  sectionTitle,
  compact = false,
  disabled = false,
  onSelectAction,
  className,
}: {
  sectionTitle: string
  compact?: boolean
  disabled?: boolean
  onSelectAction: (sectionTitle: string, action: SectionCopilotAction) => void
  className?: string
}) {
  return (
    <div
      data-section-toolbar="true"
      onPointerDown={(event) => event.stopPropagation()}
      className={cn(
        'inline-flex flex-wrap items-center gap-0.5 rounded-lg border border-[#E7E9F3] bg-white/95 p-0.5 shadow-[0_4px_14px_rgba(20,21,43,.08)] backdrop-blur-xs dark:border-[#23283B] dark:bg-[#161926]/95',
        className,
      )}
    >
      {SECTION_COPILOT_ACTIONS.map((action) => {
        const Icon = SECTION_ACTION_ICONS[action.id]
        return (
          <button
            key={action.id}
            type="button"
            disabled={disabled}
            title={`${action.label}「${sectionTitle}」`}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onSelectAction(sectionTitle, action)}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[#565A78] transition-colors hover:bg-[#EEF0FF] hover:text-[#5A6ACF] disabled:opacity-45 dark:text-[#94A3B8] dark:hover:bg-[#1E2436] dark:hover:text-[#A5B4FC]"
          >
            <Icon className="size-3 shrink-0 text-[#5A6ACF]" />
            <span>{compact ? action.shortLabel : action.label}</span>
          </button>
        )
      })}
    </div>
  )
}
