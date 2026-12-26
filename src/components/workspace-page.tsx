'use client'

import { useQuery } from '@tanstack/react-query'
import { AlertCircle } from 'lucide-react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import type { CSSProperties } from 'react'
import { AgentChatPane } from '@/components/agent-chat-pane'
import { AppFrame, AppFrameNavButtons } from '@/components/app-frame'
import { ResumeArtifactPane } from '@/components/resume-artifact-pane'
import { ResumeJdSheet } from '@/components/resume-jd-sheet'
import { ResumeRevisionSheet } from '@/components/resume-revision-sheet'
import { Button } from '@/components/ui/button'
import {
  MIN_RIGHT_PANE,
  useRightPaneResize,
} from '@/components/workspace/use-right-pane-resize'
import { useWorkspaceController } from '@/components/workspace/use-workspace-controller'
import { WorkspaceSkeleton } from '@/components/workspace/workspace-skeleton'
import { api } from '@/lib/api'
import type { ResumeDetail } from '@/lib/types'
import { cn } from '@/lib/utils'

export default function WorkspacePage() {
  const params = useParams<{ id: string }>()
  const id = params.id
  const resume = useQuery({
    queryKey: ['resume', id],
    queryFn: () => api<ResumeDetail>(`/api/resumes/${id}`),
  })

  if (resume.isLoading) {
    return (
      <AppFrame fullBleed>
        <WorkspaceSkeleton />
      </AppFrame>
    )
  }

  if (resume.error || !resume.data) {
    return (
      <AppFrame fullBleed>
        <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-[#FEF3F2] text-[#B42318]">
            <AlertCircle className="size-6" />
          </div>
          <p className="text-[15px] font-bold text-[#14152B]">
            {resume.error?.message ?? '未找到这份简历'}
          </p>
          <p className="text-[13px] text-[#8C8FA8]">
            该简历可能已被删除或无权访问，可从左侧选择其它简历或回到首页新建。
          </p>
          <Link href="/" className="mt-1">
            <Button variant="outline" className="h-9 rounded-xl bg-white">
              返回新对话首页
            </Button>
          </Link>
        </div>
      </AppFrame>
    )
  }

  return <WorkspaceReady key={id} id={id} detail={resume.data} />
}

function WorkspaceReady({ id, detail }: { id: string; detail: ResumeDetail }) {
  const ws = useWorkspaceController(id, detail)
  const {
    splitRef,
    rightPaneWidth,
    resizing,
    handleResizePointerDown,
    handleResizePointerMove,
    handleResizePointerUp,
    handleResizeKeyDown,
  } = useRightPaneResize()

  return (
    <AppFrame fullBleed>
      <div
        ref={splitRef}
        className={cn(
          'flex h-full w-full overflow-hidden',
          resizing && 'cursor-col-resize select-none',
        )}
      >
        {/* 中间栏：沉浸式简历 Agent 对话区 */}
        <div
          className={cn(
            'h-full min-w-0 flex-1 overflow-hidden',
            ws.mobileTab === 'chat' ? 'flex' : 'hidden lg:flex',
          )}
        >
          <AgentChatPane
            title={ws.title}
            onTitleChange={ws.setTitle}
            onTitleSave={() => void ws.saveTitle()}
            emptyBody={ws.emptyBody}
            configured={ws.configured}
            configLoading={ws.configLoading}
            messages={ws.chat.messages}
            status={ws.chat.status}
            chatError={ws.chat.error}
            onClearError={() => ws.chat.clearError()}
            onSendMessage={(text, options) =>
              void ws.handleSendChatMessage(text, options)
            }
            overviewSummary={ws.overviewSummary}
            overviewLoading={ws.overviewLoading}
            onStop={ws.handleStopChat}
            onRegenerate={(messageId) =>
              void ws.handleRegenerateMessage(messageId)
            }
            onEditMessage={(messageId, nextText) =>
              void ws.handleEditAndResendMessage(messageId, nextText)
            }
            onClearMessages={() => void ws.handleClearMessages()}
            rightPaneOpen={ws.rightPaneOpen}
            onToggleRightPane={() => ws.setRightPaneOpen((open) => !open)}
            mobileTab={ws.mobileTab}
            onMobileTabChange={ws.setMobileTab}
            activeProposalId={ws.pendingProposal?.id ?? null}
            onInspectDiff={() => {
              ws.setRightPaneOpen(true)
              ws.setArtifactMode(ws.pendingProposal ? 'diff' : 'preview')
              ws.setMobileTab('artifact')
            }}
            onInspectPreview={() => {
              ws.setRightPaneOpen(true)
              ws.setArtifactMode('preview')
              ws.setMobileTab('artifact')
            }}
            quotedSelections={ws.quotedSelections}
            onRemoveQuote={(quoteId) =>
              ws.setQuotedSelections((prev) =>
                prev.filter((item) => item.id !== quoteId),
              )
            }
            onClearQuotes={() => ws.setQuotedSelections([])}
            focusSignal={ws.chatFocusSignal}
            draftPrefill={ws.chatPrefill}
            hasTargetJd={ws.targetJd.trim().length > 0}
            jdScore={ws.jdDiagnosis?.score ?? null}
            onOpenJdPanel={() => {
              void ws.flushPendingBodySave()
              ws.setJdSheetOpen(true)
            }}
            onExecuteJdChecklist={ws.handleExecuteJdChecklist}
          />
        </div>

        {ws.rightPaneOpen ? (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="调整对话栏与简历栏宽度"
            aria-valuemin={MIN_RIGHT_PANE}
            aria-valuemax={1200}
            aria-valuenow={Math.round(rightPaneWidth)}
            tabIndex={0}
            onPointerDown={handleResizePointerDown}
            onPointerMove={handleResizePointerMove}
            onPointerUp={handleResizePointerUp}
            onPointerCancel={handleResizePointerUp}
            onKeyDown={handleResizeKeyDown}
            className={cn(
              'relative z-20 hidden w-px shrink-0 cursor-col-resize touch-none bg-border outline-none lg:block',
              'before:pointer-events-none before:absolute before:inset-y-0 before:left-1/2 before:w-px before:-translate-x-1/2 before:bg-border before:content-[""]',
              'hover:before:w-0.5 hover:before:bg-[#5A6ACF] focus-visible:before:w-0.5 focus-visible:before:bg-[#5A6ACF]',
              'after:absolute after:inset-y-0 after:left-0 after:-right-3 after:content-[""]',
              resizing && 'before:w-0.5 before:bg-[#5A6ACF]',
            )}
          />
        ) : null}

        {/* 最右栏：简历预览与 Markdown 源码合一面板 */}
        <div
          className={cn(
            'h-full flex-col overflow-hidden bg-[#F6F7FB]',
            ws.mobileTab === 'artifact' ? 'flex w-full' : 'hidden',
            ws.rightPaneOpen
              ? 'lg:flex lg:w-(--right-pane-width) lg:min-w-[420px] lg:shrink-0'
              : 'lg:hidden',
          )}
          style={
            {
              '--right-pane-width': `${rightPaneWidth}px`,
            } as CSSProperties
          }
        >
          {/* 小屏下处于「简历」视图时提供返回对话的顶栏切换 */}
          <div className="flex h-12 shrink-0 items-center justify-between border-b border-[#E7E9F3] bg-white px-3 lg:hidden">
            <div className="flex min-w-0 items-center gap-1.5">
              <AppFrameNavButtons />
              <span className="truncate text-[14px] font-bold text-[#14152B]">
                {ws.title}
              </span>
            </div>
            <div
              role="tablist"
              aria-label="工作区视图切换"
              className="flex rounded-lg border border-[#E7E9F3] bg-[#F6F7FB] p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={false}
                onClick={() => ws.setMobileTab('chat')}
                className="rounded-md px-2.5 py-1 text-[12px] font-semibold text-[#565A78]"
              >
                对话
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={true}
                onClick={() => ws.setMobileTab('artifact')}
                className="rounded-md bg-white px-2.5 py-1 text-[12px] font-semibold text-[#5A6ACF] shadow-2xs"
              >
                简历
              </button>
            </div>
          </div>

          <ResumeArtifactPane
            mode={ws.artifactMode}
            onModeChange={ws.setArtifactMode}
            body={ws.body}
            onBodyChange={ws.handleBodyChange}
            templateId={ws.templateId}
            onTemplateChange={(next) => void ws.changeTemplate(next)}
            pendingProposal={ws.pendingProposal}
            resolvingProposal={ws.resolveProposal.isPending}
            onAcceptProposal={({ resolvedBody, acceptedCount, totalCount }) =>
              ws.resolveProposal.mutate({
                action: 'accept',
                resolvedBody,
                acceptedCount,
                totalCount,
              })
            }
            onRejectProposal={() =>
              ws.resolveProposal.mutate({ action: 'reject' })
            }
            onRegenerateProposalOnLatest={
              ws.chat.messages.length > 0 && ws.configured
                ? () => void ws.handleRegenerateProposalOnLatest()
                : undefined
            }
            revisionCount={ws.revisionCount}
            onOpenRevisions={() => {
              void ws.flushPendingBodySave()
              ws.setRevisionsOpen(true)
            }}
            exportingFormat={ws.exportingFormat}
            onExport={(format) => void ws.exportFile(format)}
            saveStatus={ws.saveStatus}
            aiSyncing={ws.aiSyncing}
            streamingDraft={ws.streamingDraft}
            copilotDisabled={!ws.configured || ws.chatBusy}
            onStopAi={ws.handleStopChat}
            onQuoteSelection={ws.handleQuoteSelection}
            onSectionAction={ws.handleSectionAction}
            onInlineAskAction={ws.handleInlineAskAction}
            onCompressToOnePage={ws.handleCompressToOnePage}
          />
        </div>
      </div>

      <ResumeJdSheet
        resumeId={id}
        open={ws.jdSheetOpen}
        onOpenChange={ws.setJdSheetOpen}
        targetJd={ws.targetJd}
        jdDiagnosis={ws.jdDiagnosis}
        currentBody={
          ws.pendingProposal ? ws.pendingProposal.proposedBody : ws.body
        }
        configured={ws.configured}
        chatBusy={ws.chatBusy}
        onTargetJdSaved={(nextJd) => {
          ws.setTargetJd(nextJd)
          if (!nextJd) {
            ws.setJdDiagnosis(null)
          }
        }}
        onDiagnosisUpdated={(data) => {
          ws.setTargetJd(data.targetJd)
          ws.setJdDiagnosis(data.diagnosis)
        }}
        onExecuteChecklist={ws.handleExecuteJdChecklist}
      />

      <ResumeRevisionSheet
        resumeId={id}
        open={ws.revisionsOpen}
        onOpenChange={ws.setRevisionsOpen}
        currentBody={ws.body}
        templateId={ws.templateId}
        onRestored={ws.handleRevisionRestored}
        onRevisionCountChange={ws.setRevisionCount}
      />
    </AppFrame>
  )
}
