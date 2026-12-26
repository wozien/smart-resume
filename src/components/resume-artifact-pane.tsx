'use client'

import {
  Eye,
  GitCompareArrows,
  Lock,
  MessageSquareQuote,
  Sparkles,
  Square,
} from 'lucide-react'
import { useState } from 'react'
import {
  MarkdownSourceEditor,
  isMacPlatform,
} from '@/components/markdown-source-editor'
import {
  ArtifactToolbar,
  type ArtifactMode,
  type SaveStatus,
} from '@/components/resume-artifact/artifact-toolbar'
import { ResumeProposalReview } from '@/components/resume-diff-view'
import { ResumePreview } from '@/components/resume-preview'
import { NAMED_SECTIONS, type TemplateId } from '@/lib/constants'
import type {
  SectionCopilotAction,
  StreamingDraftState,
} from '@/lib/resume-copilot'
import type { ResumeProposal, SelectedResumeQuote } from '@/lib/types'

export type { ArtifactMode, SaveStatus }

export function ResumeArtifactPane({
  mode,
  onModeChange,
  body,
  onBodyChange,
  templateId,
  onTemplateChange,
  pendingProposal,
  resolvingProposal,
  onAcceptProposal,
  onRejectProposal,
  onRegenerateProposalOnLatest,
  revisionCount,
  onOpenRevisions,
  exportingFormat,
  onExport,
  saveStatus,
  aiSyncing = false,
  streamingDraft = null,
  copilotDisabled = false,
  onStopAi,
  onQuoteSelection,
  onSectionAction,
  onInlineAskAction,
  onCompressToOnePage,
}: {
  mode: ArtifactMode
  onModeChange: (mode: ArtifactMode) => void
  body: string
  onBodyChange: (body: string) => void
  templateId: TemplateId
  onTemplateChange: (templateId: TemplateId) => void
  pendingProposal: ResumeProposal | null
  resolvingProposal: boolean
  onAcceptProposal: (params: {
    resolvedBody: string
    acceptedCount: number
    totalCount: number
  }) => void
  onRejectProposal: () => void
  onRegenerateProposalOnLatest?: () => void
  revisionCount: number
  onOpenRevisions: () => void
  exportingFormat: 'pdf' | 'docx' | null
  onExport: (format: 'pdf' | 'docx') => void
  saveStatus: SaveStatus
  aiSyncing?: boolean
  streamingDraft?: StreamingDraftState | null
  copilotDisabled?: boolean
  onStopAi?: () => void
  onQuoteSelection: (quote: SelectedResumeQuote) => void
  onSectionAction?: (
    sectionTitle: string,
    action: SectionCopilotAction,
  ) => void
  onInlineAskAction?: (quote: SelectedResumeQuote, instruction: string) => void
  onCompressToOnePage?: (estimatedPages: number) => void
}) {
  const [editorSelection, setEditorSelection] =
    useState<SelectedResumeQuote | null>(null)
  const [isMac] = useState(isMacPlatform)
  const shortcutHint = isMac ? '⌘I / ⌘L' : 'Ctrl+I / Ctrl+L'
  const effectiveMode: ArtifactMode =
    streamingDraft && mode === 'diff'
      ? 'preview'
      : mode === 'diff' && !pendingProposal
        ? 'preview'
        : mode
  const emptyBody = body.trim().length === 0

  function insertSectionHeading(sectionName: string) {
    const heading = `## ${sectionName}\n`
    if (body.includes(`## ${sectionName}`)) return
    const prefix =
      body.trim().length === 0 ? '' : `${body.replace(/\s+$/, '')}\n\n`
    onBodyChange(`${prefix}${heading}`)
  }

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col overflow-hidden bg-[#F6F7FB]">
      <ArtifactToolbar
        effectiveMode={effectiveMode}
        onModeChange={onModeChange}
        hasPendingProposal={Boolean(pendingProposal)}
        streamingDraft={streamingDraft}
        aiSyncing={aiSyncing}
        saveStatus={saveStatus}
        templateId={templateId}
        onTemplateChange={onTemplateChange}
        revisionCount={revisionCount}
        onOpenRevisions={onOpenRevisions}
        emptyBody={emptyBody}
        exportingFormat={exportingFormat}
        onExport={onExport}
      />

      {/* 在预览/源码视图下提醒存在待审提案（流式撰写期间优先展示实时预览提示） */}
      {streamingDraft && effectiveMode === 'preview' ? (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#5A6ACF]/25 bg-[#EEF0FF]/80 px-4 py-2 text-[12px] text-[#14152B] dark:border-[#6366F1]/35 dark:bg-[#1E2436] dark:text-[#F1F5F9]">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Sparkles className="size-3.5 shrink-0 animate-pulse text-[#5A6ACF]" />
            <span className="truncate font-semibold text-[#5A6ACF] dark:text-[#A5B4FC]">
              {streamingDraft.targetSection
                ? `AI 正在撰写「${streamingDraft.targetSection}」实时预览`
                : 'AI 正在撰写实时预览'}
            </span>
            <span className="hidden font-mono text-[11px] text-[#565A78] sm:inline dark:text-[#94A3B8]">
              已输出 {streamingDraft.charCount} 字 · 完成后进入 Diff 确认
            </span>
          </div>
          {onStopAi ? (
            <button
              type="button"
              onClick={onStopAi}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#F04438]/35 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#B42318] transition-colors hover:bg-[#FEF3F2] dark:bg-[#161926] dark:text-[#FCA5A5]"
            >
              <Square className="size-2.5 fill-current" />
              停止生成
            </button>
          ) : null}
        </div>
      ) : pendingProposal && effectiveMode !== 'diff' ? (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#5A6ACF]/20 bg-[#EEF0FF]/75 px-4 py-2 text-[12px] text-[#14152B] dark:border-[#6366F1]/30 dark:bg-[#1E2436] dark:text-[#F1F5F9]">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <GitCompareArrows className="size-3.5 shrink-0 text-[#5A6ACF]" />
            <span className="truncate font-medium">
              有待确认的 AI 变更提案：{pendingProposal.summary}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              disabled={resolvingProposal}
              onClick={onRejectProposal}
              className="rounded-lg border border-[#E7E9F3] bg-white px-2.5 py-1 text-[11px] font-medium text-[#565A78] transition-colors hover:border-[#F04438]/40 hover:text-[#B42318] dark:border-[#23283B] dark:bg-[#121521]"
            >
              放弃提案
            </button>
            <button
              type="button"
              onClick={() => onModeChange('diff')}
              className="rounded-lg bg-[#5A6ACF] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#4f5dbb]"
            >
              去对比确认
            </button>
          </div>
        </div>
      ) : null}

      {/* 内容视图：Diff 审核 / 预览 / Markdown 源码 */}
      {effectiveMode === 'diff' && pendingProposal ? (
        <ResumeProposalReview
          key={pendingProposal.id}
          proposal={pendingProposal}
          currentBody={body}
          templateId={templateId}
          resolving={resolvingProposal}
          onAccept={onAcceptProposal}
          onReject={onRejectProposal}
          onRegenerateOnLatest={onRegenerateProposalOnLatest}
        />
      ) : effectiveMode === 'preview' ? (
        <div className="pane-scroll flex-1 overflow-y-auto p-4 sm:p-6">
          <ResumePreview
            body={body}
            templateId={templateId}
            aiSyncing={aiSyncing}
            streamingDraft={streamingDraft}
            copilotDisabled={copilotDisabled}
            onSwitchToSource={() => onModeChange('source')}
            onSectionAction={onSectionAction}
            onInlineAskAction={onInlineAskAction}
            onQuoteToChat={onQuoteSelection}
            onCompressToOnePage={onCompressToOnePage}
          />
        </div>
      ) : (
        <div className="flex flex-1 flex-col overflow-hidden bg-white">
          {/* AI 生成提案期间锁定源码区以防编辑冲突 */}
          {aiSyncing || streamingDraft ? (
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#5A6ACF]/25 bg-[#EEF0FF]/75 px-4 py-2 text-[12px] text-[#5A6ACF] dark:border-[#6366F1]/30 dark:bg-[#1E2436] dark:text-[#A5B4FC]">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <Lock className="size-3.5 shrink-0" />
                <span className="truncate font-medium">
                  AI 正在基于当前正文生成变更提案，源码区暂已只读锁定以防编辑冲突
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {streamingDraft ? (
                  <button
                    type="button"
                    onClick={() => onModeChange('preview')}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#5A6ACF] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#4f5dbb]"
                  >
                    <Eye className="size-3" />
                    查看实时预览
                  </button>
                ) : null}
                {onStopAi ? (
                  <button
                    type="button"
                    onClick={onStopAi}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#F04438]/35 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#B42318] transition-colors hover:bg-[#FEF3F2] dark:bg-[#161926] dark:text-[#FCA5A5]"
                  >
                    <Square className="size-2.5 fill-current" />
                    停止生成
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          {/* 源码模式快捷章节插入条 */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F2F8] bg-[#FAFBFF] px-4 py-2">
            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-1 text-[11px] font-medium text-[#8C8FA8]">
                快捷插入章节：
              </span>
              {NAMED_SECTIONS.map((section) => (
                <button
                  key={section}
                  type="button"
                  disabled={aiSyncing}
                  onClick={() => insertSectionHeading(section)}
                  className="rounded-md border border-[#E7E9F3] bg-white px-2 py-0.5 text-[11px] font-medium text-[#565A78] transition-colors hover:border-[#5A6ACF]/40 hover:bg-[#EEF0FF] hover:text-[#5A6ACF] disabled:opacity-50"
                >
                  + {section}
                </button>
              ))}
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] text-[#8C8FA8]">
              <Sparkles className="size-3 text-[#5A6ACF]" />
              {aiSyncing ? 'AI 提案中（只读）' : '实时自动保存'}
            </span>
          </div>

          <MarkdownSourceEditor
            value={body}
            onChange={onBodyChange}
            readOnly={aiSyncing || Boolean(streamingDraft)}
            copilotDisabled={copilotDisabled}
            onQuoteToChat={onQuoteSelection}
            onInlineAskAction={onInlineAskAction}
            onSectionAction={onSectionAction}
            onSelectionChange={setEditorSelection}
          />

          {/* 底部轻量编辑器状态栏 */}
          <div className="flex h-8 shrink-0 items-center justify-between gap-2 border-t border-[#F1F2F8] bg-[#FAFBFF] px-4 text-[11px] text-[#8C8FA8]">
            <span className="truncate">
              {body ? body.split('\n').length : 0} 行 · {body.length} 字符
              {editorSelection
                ? ` · 已选 L${editorSelection.startLine}${
                    editorSelection.endLine > editorSelection.startLine
                      ? `-${editorSelection.endLine}`
                      : ''
                  }（${editorSelection.text.length} 字）`
                : ''}
            </span>
            {editorSelection ? (
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onQuoteSelection(editorSelection)}
                className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#EEF0FF] px-2 py-0.5 text-[11px] font-semibold text-[#5A6ACF] transition-colors hover:bg-[#5A6ACF] hover:text-white"
              >
                <MessageSquareQuote className="size-3" />
                <span>引用到 AI 对话 ({isMac ? '⌘I' : 'Ctrl+I'})</span>
              </button>
            ) : (
              <span className="hidden truncate sm:inline">
                选中正文按 {shortcutHint} 引用到 AI 对话
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
