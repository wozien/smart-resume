'use client'

import {
  ArrowUp,
  BookUser,
  Eraser,
  MessageSquareQuote,
  Square,
  Target,
  Wand2,
  X,
} from 'lucide-react'
import type { RefObject } from 'react'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import type { OverviewSummary } from '@/lib/resume-overview'
import type { SelectedResumeQuote } from '@/lib/types'
import { cn } from '@/lib/utils'
import {
  ChatQuoteComposer,
  type ChatQuoteComposerHandle,
} from './chat-quote-composer'
import {
  MULTI_QUOTE_QUICK_ACTION,
  OVERVIEW_CREATE_ACTIONS,
  OVERVIEW_POLISH_ACTIONS,
  QUOTE_QUICK_ACTIONS,
} from './constants'

export function ChatComposerBar({
  composerRef,
  configured,
  busy,
  emptyBody,
  draftHasText,
  onDraftHasTextChange,
  attachOverview,
  onDismissOverview,
  onToggleOverview,
  overviewSummary,
  quotedSelections,
  onRemoveQuote,
  onClearQuotes,
  hasTargetJd,
  jdScore,
  onOpenJdPanel,
  canClearMessages,
  onRequestClearMessages,
  onSend,
  onSubmitComposer,
  onStop,
}: {
  composerRef: RefObject<ChatQuoteComposerHandle | null>
  configured: boolean
  busy: boolean
  emptyBody: boolean
  draftHasText: boolean
  onDraftHasTextChange: (hasText: boolean) => void
  attachOverview: boolean
  onDismissOverview: () => void
  onToggleOverview: () => void
  overviewSummary: OverviewSummary
  quotedSelections: SelectedResumeQuote[]
  onRemoveQuote: (id: string) => void
  onClearQuotes: () => void
  hasTargetJd: boolean
  jdScore: number | null
  onOpenJdPanel: () => void
  canClearMessages: boolean
  onRequestClearMessages: () => void
  onSend: (text: string, overrideIncludeOverview?: boolean) => void
  onSubmitComposer: () => void
  onStop: () => void
}) {
  const overviewQuickActions = emptyBody
    ? OVERVIEW_CREATE_ACTIONS
    : OVERVIEW_POLISH_ACTIONS

  return (
    <div className="shrink-0 px-4 pt-1 pb-4 sm:px-6">
      <form
        className="mx-auto w-full max-w-2xl"
        onSubmit={(event) => {
          event.preventDefault()
          onSubmitComposer()
        }}
      >
        <div
          className={cn(
            'rounded-2xl border bg-white p-3 shadow-[0_4px_20px_rgba(20,21,43,.05)] transition-all focus-within:border-[#5A6ACF]/50 focus-within:shadow-[0_8px_28px_rgba(90,106,207,.12)]',
            quotedSelections.length > 0 || attachOverview
              ? 'border-[#5A6ACF]/45'
              : 'border-[#E7E9F3]',
          )}
        >
          {attachOverview ? (
            <div className="mb-2 space-y-2 border-b border-[#F1F2F8] pb-2.5 dark:border-[#1E2436]">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[#5A6ACF]/25 bg-[#EEF0FF]/60 px-2.5 py-1.5 text-[12px] dark:border-[#6366F1]/35 dark:bg-[#1E2436]">
                <div className="flex min-w-0 flex-1 items-center gap-1.5">
                  <BookUser className="size-3.5 shrink-0 text-[#5A6ACF]" />
                  <span className="shrink-0 font-semibold text-[#5A6ACF]">
                    @简历概况
                  </span>
                  <span className="truncate text-[11px] text-[#565A78] dark:text-[#94A3B8]">
                    {overviewSummary.brief
                      ? `本轮将按需读取：${overviewSummary.brief}`
                      : '本轮将按需读取个人中心简历概况'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onDismissOverview}
                  aria-label="取消引用简历概况"
                  className="flex size-5 shrink-0 items-center justify-center rounded-md text-[#8C8FA8] transition-colors hover:bg-white hover:text-[#B42318] dark:hover:bg-[#161926]"
                >
                  <X className="size-3.5" />
                </button>
              </div>

              {configured && !draftHasText && quotedSelections.length === 0 ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-[#8C8FA8]">快捷指令：</span>
                  {overviewQuickActions.map((action) => (
                    <button
                      key={action.label}
                      type="button"
                      disabled={busy}
                      onClick={() => onSend(action.instruction, true)}
                      className="rounded-full border border-[#E7E9F3] bg-[#FAFBFF] px-2.5 py-0.5 text-[11px] font-medium text-[#565A78] transition-colors hover:border-[#5A6ACF]/40 hover:bg-[#EEF0FF] hover:text-[#5A6ACF] disabled:opacity-50 dark:border-[#23283B] dark:bg-[#121521]"
                    >
                      {action.label}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          <ChatQuoteComposer
            ref={composerRef}
            quotes={quotedSelections}
            disabled={!configured || busy}
            onRemoveQuote={onRemoveQuote}
            onContentChange={({ hasText }) => onDraftHasTextChange(hasText)}
            onSubmit={onSubmitComposer}
            placeholder={
              !configured
                ? '请先在设置中配置模型密钥…'
                : attachOverview
                  ? '已引用「简历概况」，说明你想筛选哪类经历或针对什么岗位改写（例如：挑两段后端项目补充进来）…'
                  : emptyBody
                    ? '回答 Agent 的提问，或直接粘贴你的经历描述（Enter 发送，Shift + Enter 换行）…'
                    : '告诉 Agent 你想润色哪一段、补充什么指标或针对哪个岗位优化…'
            }
          />

          {/* 多处引用轻量辅助条：保持单行紧凑，提供快捷指令与一键清空 */}
          {quotedSelections.length > 0 ? (
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5 border-t border-[#F1F2F8] pt-2 dark:border-[#1E2436]">
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5A6ACF]">
                  <MessageSquareQuote className="size-3" />
                  已引用 {quotedSelections.length} 处
                </span>
                {configured && !draftHasText ? (
                  <>
                    {QUOTE_QUICK_ACTIONS.map((action) => (
                      <button
                        key={action.label}
                        type="button"
                        disabled={busy}
                        onClick={() => onSend(action.instruction)}
                        className="rounded-full border border-[#E7E9F3] bg-[#FAFBFF] px-2 py-0.5 text-[11px] font-medium text-[#565A78] transition-colors hover:border-[#5A6ACF]/40 hover:bg-[#EEF0FF] hover:text-[#5A6ACF] disabled:opacity-50 dark:border-[#23283B] dark:bg-[#121521]"
                      >
                        {action.label}
                      </button>
                    ))}
                    {quotedSelections.length >= 2 ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          onSend(MULTI_QUOTE_QUICK_ACTION.instruction)
                        }
                        className="rounded-full border border-[#5A6ACF]/35 bg-[#EEF0FF]/70 px-2 py-0.5 text-[11px] font-semibold text-[#5A6ACF] transition-colors hover:bg-[#5A6ACF] hover:text-white disabled:opacity-50"
                      >
                        {MULTI_QUOTE_QUICK_ACTION.label}
                      </button>
                    ) : null}
                  </>
                ) : (
                  <span className="hidden text-[11px] text-[#8C8FA8] sm:inline">
                    悬停芯片可看原文，Backspace 或 × 移除
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={onClearQuotes}
                className="shrink-0 text-[11px] font-medium text-[#8C8FA8] transition-colors hover:text-[#B42318]"
              >
                清空引用
              </button>
            </div>
          ) : null}

          <div className="mt-1.5 flex items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#8C8FA8]">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#F6F7FB] px-2.5 py-1 font-medium text-[#565A78]">
                <Wand2 className="size-3 text-[#5A6ACF]" />
                {emptyBody ? '创建模式' : '润色模式'}
              </span>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <button
                      type="button"
                      disabled={!configured || busy}
                      onClick={onToggleOverview}
                      aria-pressed={attachOverview}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-medium transition-colors disabled:opacity-50',
                        attachOverview
                          ? 'border-[#5A6ACF]/45 bg-[#EEF0FF] text-[#5A6ACF]'
                          : 'border-[#E7E9F3] bg-white text-[#565A78] hover:border-[#5A6ACF]/35 hover:bg-[#EEF0FF]/60 hover:text-[#5A6ACF]',
                      )}
                    />
                  }
                >
                  <BookUser className="size-3" />
                  <span>@简历概况</span>
                </TooltipTrigger>
                <TooltipContent side="top" sideOffset={6}>
                  {overviewSummary.hasContent
                    ? `按需让 AI 读取个人中心「简历概况」（${overviewSummary.brief}）`
                    : '个人中心「简历概况」暂无内容，点击去填写'}
                </TooltipContent>
              </Tooltip>
              <button
                type="button"
                onClick={onOpenJdPanel}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-medium transition-colors',
                  hasTargetJd
                    ? 'border-[#5A6ACF]/35 bg-[#EEF0FF]/70 text-[#5A6ACF] hover:bg-[#EEF0FF]'
                    : 'border-[#E7E9F3] bg-white text-[#565A78] hover:border-[#5A6ACF]/35 hover:bg-[#EEF0FF]/60 hover:text-[#5A6ACF]',
                )}
              >
                <Target className="size-3" />
                <span>
                  {hasTargetJd
                    ? `目标 JD 已生效${jdScore !== null ? ` · ${jdScore}分` : ''}`
                    : '目标 JD'}
                </span>
              </button>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {/* 清空对话（保留正文）：置于发送按钮左侧，方便随时重置对话上下文 */}
              {canClearMessages ? (
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <button
                        type="button"
                        disabled={busy}
                        onClick={onRequestClearMessages}
                        aria-label="清空对话（保留正文）"
                        className="flex size-8 shrink-0 items-center justify-center rounded-full text-[#8C8FA8] transition-colors hover:bg-[#FEF3F2] hover:text-[#B42318] disabled:opacity-45"
                      />
                    }
                  >
                    <Eraser className="size-4" />
                  </TooltipTrigger>
                  <TooltipContent side="top" sideOffset={6}>
                    清空对话（保留正文）
                  </TooltipContent>
                </Tooltip>
              ) : null}

              {busy ? (
                <button
                  type="button"
                  onClick={onStop}
                  aria-label="停止生成"
                  title="停止生成"
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-[#F04438]/35 bg-[#FEF3F2] px-3 text-[12px] font-semibold text-[#B42318] transition-colors hover:bg-[#FEE4E2] dark:border-[#7F1D1D] dark:bg-[#450A0A] dark:text-[#FCA5A5]"
                >
                  <Square className="size-3 fill-current" />
                  <span>停止</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!configured || !draftHasText}
                  aria-label="发送消息"
                  className={cn(
                    'flex size-8 shrink-0 items-center justify-center rounded-full transition-all',
                    configured && draftHasText
                      ? 'bg-[#5A6ACF] text-white shadow-xs hover:bg-[#4f5dbb]'
                      : 'bg-[#EEF0F5] text-[#8C8FA8]',
                  )}
                >
                  <ArrowUp className="size-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </form>
    </div>
  )
}
