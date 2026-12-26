'use client'

import type { ChatStatus, UIMessage } from 'ai'
import { Loader2, PanelRightClose, PanelRightOpen } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { ChatComposerBar } from '@/components/agent-chat/chat-composer-bar'
import { ChatMessageList } from '@/components/agent-chat/chat-message-list'
import type { ChatQuoteComposerHandle } from '@/components/agent-chat/chat-quote-composer'
import { InterviewProgressBar } from '@/components/agent-chat/interview-progress-bar'
import { AppFrameNavButtons } from '@/components/app-frame'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { composeMessageWithQuotes } from '@/lib/resume-copilot'
import {
  DEFAULT_INTERVIEW_PROGRESS,
  extractLatestInterviewProgress,
} from '@/lib/resume-interview'
import type { OverviewSummary } from '@/lib/resume-overview'
import type {
  JdOptimizationItem,
  ResumeJdDiagnosis,
  SelectedResumeQuote,
} from '@/lib/types'
import { cn } from '@/lib/utils'

export function AgentChatPane({
  title,
  onTitleChange,
  onTitleSave,
  emptyBody,
  configured,
  configLoading,
  messages,
  status,
  chatError,
  onClearError,
  onSendMessage,
  onStop,
  onRegenerate,
  onEditMessage,
  onClearMessages,
  rightPaneOpen,
  onToggleRightPane,
  mobileTab,
  onMobileTabChange,
  activeProposalId,
  onInspectDiff,
  onInspectPreview,
  quotedSelections,
  onRemoveQuote,
  onClearQuotes,
  focusSignal,
  draftPrefill,
  overviewSummary,
  overviewLoading,
  hasTargetJd,
  jdScore,
  onOpenJdPanel,
  onExecuteJdChecklist,
}: {
  title: string
  onTitleChange: (value: string) => void
  onTitleSave: () => void
  emptyBody: boolean
  configured: boolean
  configLoading: boolean
  messages: UIMessage[]
  status: ChatStatus
  chatError: Error | undefined
  onClearError: () => void
  onSendMessage: (
    text: string,
    options?: { includeOverview?: boolean },
  ) => void
  onStop: () => void
  onRegenerate: (messageId?: string) => void
  onEditMessage: (messageId: string, nextText: string) => void
  onClearMessages: () => Promise<void> | void
  rightPaneOpen: boolean
  onToggleRightPane: () => void
  mobileTab: 'chat' | 'artifact'
  onMobileTabChange: (tab: 'chat' | 'artifact') => void
  activeProposalId: string | null
  onInspectDiff: () => void
  onInspectPreview: () => void
  quotedSelections: SelectedResumeQuote[]
  onRemoveQuote: (id: string) => void
  onClearQuotes: () => void
  focusSignal: number
  draftPrefill?: { id: number; text: string } | null
  overviewSummary: OverviewSummary
  overviewLoading: boolean
  hasTargetJd: boolean
  jdScore: number | null
  onOpenJdPanel: () => void
  onExecuteJdChecklist: (
    items: JdOptimizationItem[],
    diagnosis: ResumeJdDiagnosis,
  ) => void
}) {
  const router = useRouter()
  const [draftHasText, setDraftHasText] = useState(false)
  const [attachOverview, setAttachOverview] = useState(false)
  const [clearDialogOpen, setClearDialogOpen] = useState(false)
  const [clearingMessages, setClearingMessages] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  const composerRef = useRef<ChatQuoteComposerHandle>(null)
  const appliedPrefillIdRef = useRef<number | null>(null)

  const busy = status === 'submitted' || status === 'streaming'

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, status])

  useEffect(() => {
    if (focusSignal === 0) return
    const frame = requestAnimationFrame(() => {
      composerRef.current?.focus()
    })
    return () => cancelAnimationFrame(frame)
  }, [focusSignal])

  useEffect(() => {
    if (!draftPrefill || draftPrefill.id === appliedPrefillIdRef.current) return
    appliedPrefillIdRef.current = draftPrefill.id
    const frame = requestAnimationFrame(() => {
      composerRef.current?.setText(draftPrefill.text)
    })
    return () => cancelAnimationFrame(frame)
  }, [draftPrefill])

  function handleSend(
    text: string,
    overrideIncludeOverview?: boolean,
    orderedQuotes?: SelectedResumeQuote[],
  ) {
    const trimmed = text.trim()
    if (!trimmed || busy || !configured) return
    const includeOverview = overrideIncludeOverview ?? attachOverview
    const activeQuotes =
      orderedQuotes ??
      composerRef.current?.getPayload().quotes ??
      quotedSelections
    const composed = composeMessageWithQuotes(
      activeQuotes,
      trimmed,
      includeOverview,
    )
    composerRef.current?.clear()
    if (quotedSelections.length > 0) {
      onClearQuotes()
    }
    if (attachOverview) {
      setAttachOverview(false)
    }
    onSendMessage(composed, { includeOverview })
  }

  function handleSubmitComposer() {
    const payload = composerRef.current?.getPayload()
    if (!payload) return
    handleSend(payload.instruction, undefined, payload.quotes)
  }

  function handleToggleOverviewRef() {
    if (!overviewLoading && !overviewSummary.hasContent) {
      toast.info('个人中心「简历概况」暂无内容，填写后即可随时 @ 引用', {
        action: {
          label: '去填写',
          onClick: () => router.push('/account?tab=overview'),
        },
      })
      return
    }
    setAttachOverview((prev) => !prev)
    composerRef.current?.focus()
  }

  const latestInterviewProgress = extractLatestInterviewProgress(messages)
  const showInterviewProgress =
    emptyBody && configured && !activeProposalId && messages.length > 0

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col overflow-hidden bg-linear-to-b from-[#FAFBFF] to-[#F6F7FB]">
      {/* 轻量沉浸顶栏 */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[#E7E9F3] bg-white/90 px-3 backdrop-blur-md sm:px-5">
        <div className="flex min-w-0 flex-1 items-center gap-0.5">
          <AppFrameNavButtons />
          <Input
            aria-label="简历标题"
            value={title}
            onChange={(event) => onTitleChange(event.target.value)}
            onBlur={onTitleSave}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.currentTarget.blur()
              }
            }}
            className="h-8 max-w-[220px] truncate rounded-lg border-transparent bg-transparent px-1 text-[15px] font-bold tracking-tight text-[#14152B] shadow-none transition-colors hover:bg-[#F6F7FB] focus-visible:border-[#E7E9F3] focus-visible:bg-white sm:max-w-xs"
          />
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {/* 小屏：对话 / 简历 切换分段钮 */}
          <div
            role="tablist"
            aria-label="工作区视图切换"
            className="flex rounded-lg border border-[#E7E9F3] bg-[#F6F7FB] p-0.5 lg:hidden"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mobileTab === 'chat'}
              onClick={() => onMobileTabChange('chat')}
              className={cn(
                'rounded-md px-2.5 py-1 text-[12px] font-semibold transition-colors',
                mobileTab === 'chat'
                  ? 'bg-white text-[#5A6ACF] shadow-2xs'
                  : 'text-[#565A78]',
              )}
            >
              对话
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mobileTab === 'artifact'}
              onClick={() => onMobileTabChange('artifact')}
              className={cn(
                'rounded-md px-2.5 py-1 text-[12px] font-semibold transition-colors',
                mobileTab === 'artifact'
                  ? 'bg-white text-[#5A6ACF] shadow-2xs'
                  : 'text-[#565A78]',
              )}
            >
              简历
            </button>
          </div>

          {/* 桌面端：右栏折叠/展开开关 */}
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={onToggleRightPane}
                  aria-label={
                    rightPaneOpen ? '收起右侧简历栏' : '展开右侧简历栏'
                  }
                  className="hidden size-8 shrink-0 text-[#565A78] hover:bg-[#F6F7FB] hover:text-[#14152B] lg:inline-flex"
                />
              }
            >
              {rightPaneOpen ? (
                <PanelRightClose className="size-4" />
              ) : (
                <PanelRightOpen className="size-4" />
              )}
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={6}>
              {rightPaneOpen ? '收起简历栏' : '展开简历栏'}
            </TooltipContent>
          </Tooltip>
        </div>
      </header>

      {/* 创建模式引导式采访进度条 */}
      {showInterviewProgress ? (
        <InterviewProgressBar
          progress={latestInterviewProgress ?? DEFAULT_INTERVIEW_PROGRESS}
          busy={busy}
          onPickDimension={(promptHint) =>
            composerRef.current?.appendLine(promptHint)
          }
          onGenerateDraft={() =>
            handleSend(
              '目前提供的信息已经够了，请先帮我生成一版符合规范的完整中文简历初稿；缺少的具体指标可以用占位符标出，并在回复中列出需要我补充的真实数据。',
            )
          }
        />
      ) : null}

      <ChatMessageList
        configLoading={configLoading}
        configured={configured}
        emptyBody={emptyBody}
        messages={messages}
        status={status}
        busy={busy}
        chatError={chatError}
        onClearError={onClearError}
        onSendQuickPrompt={(text, includeOverview) =>
          handleSend(text, includeOverview)
        }
        onRegenerate={onRegenerate}
        onEditMessage={onEditMessage}
        activeProposalId={activeProposalId}
        onInspectDiff={onInspectDiff}
        onInspectPreview={onInspectPreview}
        overviewSummary={overviewSummary}
        hasTargetJd={hasTargetJd}
        onExecuteJdChecklist={onExecuteJdChecklist}
        bottomRef={bottomRef}
      />

      <ChatComposerBar
        composerRef={composerRef}
        configured={configured}
        busy={busy}
        emptyBody={emptyBody}
        draftHasText={draftHasText}
        onDraftHasTextChange={setDraftHasText}
        attachOverview={attachOverview}
        onDismissOverview={() => setAttachOverview(false)}
        onToggleOverview={handleToggleOverviewRef}
        overviewSummary={overviewSummary}
        quotedSelections={quotedSelections}
        onRemoveQuote={onRemoveQuote}
        onClearQuotes={onClearQuotes}
        hasTargetJd={hasTargetJd}
        jdScore={jdScore}
        onOpenJdPanel={onOpenJdPanel}
        canClearMessages={messages.length > 0}
        onRequestClearMessages={() => setClearDialogOpen(true)}
        onSend={(text, overrideIncludeOverview) =>
          handleSend(text, overrideIncludeOverview)
        }
        onSubmitComposer={handleSubmitComposer}
        onStop={onStop}
      />

      {/* 清空对话确认弹窗 */}
      <Dialog
        open={clearDialogOpen}
        onOpenChange={(open) => !clearingMessages && setClearDialogOpen(open)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>清空历史对话（保留正文）？</DialogTitle>
            <DialogDescription>
              这会删除当前简历下的全部 AI 对话记录，方便你清理过时上下文并开启新一轮独立润色。右侧的简历正文、目标 JD 与修订历史均会完整保留。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={clearingMessages}
              onClick={() => setClearDialogOpen(false)}
            >
              取消
            </Button>
            <Button
              variant="destructive"
              disabled={clearingMessages}
              onClick={() => {
                setClearingMessages(true)
                Promise.resolve(onClearMessages()).finally(() => {
                  setClearingMessages(false)
                  setClearDialogOpen(false)
                })
              }}
            >
              {clearingMessages ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  清空中…
                </>
              ) : (
                '确认清空对话'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
