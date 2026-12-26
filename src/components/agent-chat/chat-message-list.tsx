'use client'

import type { ChatStatus, UIMessage } from 'ai'
import {
  AlertCircle,
  BookUser,
  Check,
  Copy,
  KeyRound,
  RefreshCw,
  Square,
  Target,
  X,
} from 'lucide-react'
import Link from 'next/link'
import { useState, type ComponentPropsWithoutRef, type RefObject } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { BrandMark } from '@/components/brand-logo'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import type { OverviewSummary } from '@/lib/resume-overview'
import type { JdOptimizationItem, ResumeJdDiagnosis } from '@/lib/types'
import { CREATE_SUGGESTIONS, POLISH_SUGGESTIONS } from './constants'
import { extractResumeToolParts, ResumeToolCard } from './resume-tool-card'
import { UserMessageBubble } from './user-message-bubble'
import './agent-chat-markdown.css'

const markdownComponents = {
  table: ({ children, ...props }: ComponentPropsWithoutRef<'table'>) => (
    <div className="agent-chat-table-wrap">
      <table {...props}>{children}</table>
    </div>
  ),
}

function extractMessageText(message: UIMessage): string {
  return message.parts
    .map((part) => (part.type === 'text' ? part.text : ''))
    .join('')
}

function ThinkingIndicator({ label = '正在思考与分析…' }: { label?: string }) {
  return (
    <div className="inline-flex items-center gap-2.5 rounded-2xl border border-[#E7E9F3] bg-white px-3.5 py-2.5 text-[13px] text-[#565A78] shadow-2xs">
      <span className="flex items-center gap-1" aria-hidden>
        <span className="size-1.5 animate-bounce rounded-full bg-[#5A6ACF] [animation-delay:-0.3s]" />
        <span className="size-1.5 animate-bounce rounded-full bg-[#5A6ACF] [animation-delay:-0.15s]" />
        <span className="size-1.5 animate-bounce rounded-full bg-[#5A6ACF]" />
      </span>
      <span className="animate-pulse font-medium">{label}</span>
    </div>
  )
}

function AssistantMessageActions({
  text,
  onRegenerate,
}: {
  text: string
  onRegenerate: () => void
}) {
  const [copied, setCopied] = useState(false)

  async function handleCopy() {
    if (!text.trim()) return
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // clipboard unavailable
    }
  }

  return (
    <div className="flex items-center gap-1 pt-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
      {text.trim() ? (
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[#8C8FA8] transition-colors hover:bg-white hover:text-[#14152B] dark:hover:bg-[#1E2436]"
        >
          {copied ? (
            <>
              <Check className="size-3 text-[#12B76A]" />
              已复制
            </>
          ) : (
            <>
              <Copy className="size-3" />
              复制
            </>
          )}
        </button>
      ) : null}
      <button
        type="button"
        onClick={onRegenerate}
        className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[#8C8FA8] transition-colors hover:bg-white hover:text-[#5A6ACF] dark:hover:bg-[#1E2436]"
      >
        <RefreshCw className="size-3" />
        重新生成
      </button>
    </div>
  )
}

export function ChatMessageList({
  configLoading,
  configured,
  emptyBody,
  messages,
  status,
  busy,
  chatError,
  onClearError,
  onSendQuickPrompt,
  onRegenerate,
  onEditMessage,
  activeProposalId,
  onInspectDiff,
  onInspectPreview,
  overviewSummary,
  hasTargetJd,
  onExecuteJdChecklist,
  bottomRef,
}: {
  configLoading: boolean
  configured: boolean
  emptyBody: boolean
  messages: UIMessage[]
  status: ChatStatus
  busy: boolean
  chatError: Error | undefined
  onClearError: () => void
  onSendQuickPrompt: (text: string, includeOverview?: boolean) => void
  onRegenerate: (messageId?: string) => void
  onEditMessage: (messageId: string, nextText: string) => void
  activeProposalId: string | null
  onInspectDiff: () => void
  onInspectPreview: () => void
  overviewSummary: OverviewSummary
  hasTargetJd: boolean
  onExecuteJdChecklist: (
    items: JdOptimizationItem[],
    diagnosis: ResumeJdDiagnosis,
  ) => void
  bottomRef: RefObject<HTMLDivElement | null>
}) {
  const suggestions = emptyBody ? CREATE_SUGGESTIONS : POLISH_SUGGESTIONS
  const lastMessage = messages.at(-1)
  const waitingForAssistantBubble =
    status === 'submitted' && lastMessage?.role === 'user'

  return (
    <div className="pane-scroll flex-1 overflow-y-auto px-4 py-6 sm:px-6">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
        {configLoading ? (
          <div className="space-y-4 py-6" aria-label="正在加载对话配置">
            <div className="flex items-start gap-3">
              <Skeleton className="size-8 shrink-0 rounded-xl" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            </div>
          </div>
        ) : !configured ? (
          <div className="my-12 flex flex-col items-center rounded-3xl border border-[#E7E9F3] bg-white p-8 text-center shadow-[0_2px_12px_rgba(20,21,43,.04)]">
            <div className="mb-3 flex size-11 items-center justify-center rounded-2xl bg-[#EEF0FF] text-[#5A6ACF]">
              <KeyRound className="size-5" />
            </div>
            <h2 className="text-[16px] font-bold text-[#14152B]">
              配置模型后即可开启简历 Agent 对话
            </h2>
            <p className="mt-1.5 max-w-md text-[13px] leading-relaxed text-[#8C8FA8]">
              还没有保存模型密钥。你仍可在右侧直接编辑 Markdown
              源码或导出简历，配置模型后即可使用 AI 采访创建与智能润色。
            </p>
            <Link href="/settings?tab=model" className="mt-5 inline-flex">
              <Button className="h-10 rounded-xl bg-[#5A6ACF] px-5 hover:bg-[#4f5dbb]">
                前往设置配置模型
              </Button>
            </Link>
          </div>
        ) : messages.length === 0 ? (
          <div className="my-8 flex flex-col items-center text-center">
            <BrandMark
              size="xl"
              className="mb-3 shadow-[0_8px_24px_rgba(90,106,207,.24)]"
            />
            <h2 className="text-[20px] font-extrabold tracking-tight text-[#14152B] sm:text-[22px]">
              {emptyBody
                ? '准备好创建这份简历了吗？'
                : '想怎么打磨这份简历？'}
            </h2>
            <p className="mt-1.5 max-w-md text-[13px] leading-relaxed text-[#8C8FA8]">
              {emptyBody
                ? '直接告诉我你的姓名、目标岗位与核心经历，或点击下方快捷气泡由我一步步采访你。'
                : '右侧已载入当前简历正文。你可以让我按 STAR 法则润色、针对目标 JD 改写，或调整特定章节。'}
            </p>

            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {hasTargetJd && !emptyBody ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    onSendQuickPrompt(
                      '请对照本简历已绑定的目标岗位 JD，调用诊断工具输出一份详细的 JD 匹配度诊断卡片（含匹配分、命中/缺失关键词、经历相关性建议和可勾选优化清单）。',
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#5A6ACF]/45 bg-[#5A6ACF] px-4 py-2 text-[13px] font-semibold text-white shadow-2xs transition-all hover:bg-[#4f5dbb] disabled:opacity-50"
                >
                  <Target className="size-3.5" />
                  <span>对照目标 JD 诊断匹配度</span>
                </button>
              ) : null}
              {overviewSummary.hasContent ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    onSendQuickPrompt(
                      emptyBody
                        ? '请读取我的个人中心「简历概况」，整理起草一份完整的中文简历初稿'
                        : '请读取我的个人中心「简历概况」，挑选与当前简历方向相关的经历或项目补充润色',
                      true,
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#5A6ACF]/35 bg-[#EEF0FF]/70 px-4 py-2 text-[13px] font-semibold text-[#5A6ACF] shadow-2xs transition-all hover:border-[#5A6ACF]/60 hover:bg-[#EEF0FF] disabled:opacity-50"
                >
                  <BookUser className="size-3.5" />
                  <span>
                    {emptyBody
                      ? '读取「简历概况」快速起草简历'
                      : '从「简历概况」挑选经历补充到当前简历'}
                  </span>
                </button>
              ) : null}
              {suggestions.map((promptText) => (
                <button
                  key={promptText}
                  type="button"
                  disabled={busy}
                  onClick={() => onSendQuickPrompt(promptText)}
                  className="rounded-full border border-[#E7E9F3] bg-white px-4 py-2 text-[13px] font-medium text-[#565A78] shadow-2xs transition-all hover:border-[#5A6ACF]/40 hover:bg-[#EEF0FF]/60 hover:text-[#14152B] disabled:opacity-50"
                >
                  {promptText}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((message, index) => {
            const isLast = index === messages.length - 1

            if (message.role === 'user') {
              const text = extractMessageText(message)
              return (
                <div key={message.id} className="flex justify-end">
                  <UserMessageBubble
                    text={text}
                    canAct={configured && !busy}
                    onEditSubmit={(nextText) =>
                      onEditMessage(message.id, nextText)
                    }
                  />
                </div>
              )
            }

            const text = extractMessageText(message)
            const toolParts = extractResumeToolParts(message)
            const isActiveTurn = isLast && busy
            const showEmptyThinking =
              !text.trim() && toolParts.length === 0 && isActiveTurn
            const showStoppedPlaceholder =
              !text.trim() && toolParts.length === 0 && !isActiveTurn

            return (
              <div key={message.id} className="group flex items-start gap-3">
                <BrandMark size="xs" className="mt-0.5 shadow-2xs" />
                <div className="min-w-0 flex-1 space-y-2">
                  {toolParts.map((part) => (
                    <ResumeToolCard
                      key={part.toolCallId}
                      part={part}
                      isStreaming={isActiveTurn}
                      activeProposalId={activeProposalId}
                      onInspectDiff={onInspectDiff}
                      onInspectPreview={onInspectPreview}
                      onExecuteJdChecklist={onExecuteJdChecklist}
                      jdRewriteDisabled={!configured || busy}
                      jdRewriteDisabledReason={
                        !configured
                          ? '请先配置模型密钥'
                          : busy
                            ? 'AI 正在生成中，请稍候'
                            : undefined
                      }
                    />
                  ))}

                  {showEmptyThinking ? (
                    <ThinkingIndicator />
                  ) : showStoppedPlaceholder ? (
                    <div className="inline-flex flex-wrap items-center gap-2.5 rounded-2xl rounded-tl-sm border border-[#E7E9F3] bg-white px-4 py-2.5 text-[13px] text-[#565A78] shadow-[0_1px_3px_rgba(20,21,43,.03)] dark:border-[#23283B] dark:bg-[#161926] dark:text-[#94A3B8]">
                      <span className="inline-flex items-center gap-1.5">
                        <Square className="size-2.5 fill-current text-[#8C8FA8]" />
                        已停止本次生成
                      </span>
                      {configured && !busy ? (
                        <button
                          type="button"
                          onClick={() => onRegenerate(message.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#EEF0FF] px-2.5 py-0.5 text-[12px] font-semibold text-[#5A6ACF] transition-colors hover:bg-[#5A6ACF] hover:text-white dark:bg-[#1E2436] dark:text-[#A5B4FC]"
                        >
                          <RefreshCw className="size-3" />
                          重新生成
                        </button>
                      ) : null}
                    </div>
                  ) : text.trim() ? (
                    <div className="rounded-2xl rounded-tl-sm border border-[#E7E9F3] bg-white px-4 py-3 text-[14px] leading-relaxed text-[#14152B] shadow-[0_1px_3px_rgba(20,21,43,.03)]">
                      <div className="agent-chat-md">
                        <Markdown
                          remarkPlugins={[remarkGfm]}
                          components={markdownComponents}
                        >
                          {text}
                        </Markdown>
                      </div>
                      {isLast && status === 'streaming' ? (
                        <span
                          aria-hidden
                          className="ml-1 inline-block h-4 w-1.5 animate-pulse rounded-xs bg-[#5A6ACF] align-middle"
                        />
                      ) : null}
                    </div>
                  ) : null}

                  {configured &&
                  !busy &&
                  (text.trim() || toolParts.length > 0) ? (
                    <AssistantMessageActions
                      text={text}
                      onRegenerate={() => onRegenerate(message.id)}
                    />
                  ) : null}
                </div>
              </div>
            )
          })
        )}

        {waitingForAssistantBubble ? (
          <div className="flex items-start gap-3">
            <BrandMark size="xs" className="mt-0.5 shadow-2xs" />
            <ThinkingIndicator />
          </div>
        ) : null}

        {!busy && (chatError || status === 'error') ? (
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#F04438]/35 bg-[#FEF3F2] px-4 py-3 text-[13px] text-[#B42318] dark:border-[#7F1D1D] dark:bg-[#450A0A]/50 dark:text-[#FCA5A5]">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <AlertCircle className="size-4 shrink-0" />
              <span className="break-words">
                {chatError?.message ||
                  '本次生成失败，请检查模型配置或网络后重试'}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                onClick={() => onRegenerate()}
                className="h-7 gap-1 rounded-lg bg-[#B42318] px-2.5 text-[12px] text-white hover:bg-[#912018]"
              >
                <RefreshCw className="size-3" />
                重试
              </Button>
              <button
                type="button"
                onClick={onClearError}
                aria-label="关闭错误提示"
                className="flex size-7 items-center justify-center rounded-lg text-[#B42318]/75 transition-colors hover:bg-[#F04438]/10 hover:text-[#B42318]"
              >
                <X className="size-3.5" />
              </button>
            </div>
          </div>
        ) : !busy &&
          configured &&
          messages.length > 0 &&
          lastMessage?.role === 'user' ? (
          <div className="flex items-center justify-end gap-2 text-[12px] text-[#8C8FA8]">
            <span>这条消息尚未收到回复</span>
            <button
              type="button"
              onClick={() => onRegenerate()}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E7E9F3] bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#5A6ACF] transition-colors hover:border-[#5A6ACF]/40 hover:bg-[#EEF0FF]"
            >
              <RefreshCw className="size-3" />
              重新生成
            </button>
          </div>
        ) : null}

        <div ref={bottomRef} className="h-1" />
      </div>
    </div>
  )
}
