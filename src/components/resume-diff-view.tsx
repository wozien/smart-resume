'use client'

import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  GitCompareArrows,
  Loader2,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { ResumeDiffBlocks } from '@/components/resume-diff/diff-blocks'
import { ResumePreview } from '@/components/resume-preview'
import { Button } from '@/components/ui/button'
import type { TemplateId } from '@/lib/constants'
import { applyDiffDecisions, computeResumeDiff } from '@/lib/resume-diff'
import type { ResumeProposal, ResumeProposalOp } from '@/lib/types'
import { cn } from '@/lib/utils'

export { ResumeDiffBlocks }

function formatOpLabel(op: ResumeProposalOp): string {
  if (op.tool === 'replaceResumeSnippet') return '局部微调'
  if (op.tool === 'updateSection') {
    return op.target ? `更新章节 · ${op.target}` : '更新章节'
  }
  return '整篇生成/重构'
}

export function ResumeProposalReview({
  proposal,
  currentBody,
  templateId,
  resolving,
  onAccept,
  onReject,
  onRegenerateOnLatest,
}: {
  proposal: ResumeProposal
  currentBody: string
  templateId: TemplateId
  resolving: boolean
  onAccept: (params: {
    resolvedBody: string
    acceptedCount: number
    totalCount: number
  }) => void
  onReject: () => void
  onRegenerateOnLatest?: () => void
}) {
  const diff = useMemo(
    () => computeResumeDiff(proposal.baseBody, proposal.proposedBody),
    [proposal.baseBody, proposal.proposedBody],
  )

  const [rejectedIds, setRejectedIds] = useState<Set<string>>(() => new Set())
  const [subView, setSubView] = useState<'diff' | 'preview'>(
    proposal.baseBody.trim().length === 0 ? 'preview' : 'diff',
  )
  const [showOps, setShowOps] = useState(false)

  const acceptedIds = useMemo(() => {
    const next = new Set<string>()
    for (const hunk of diff.hunks) {
      if (!rejectedIds.has(hunk.id)) next.add(hunk.id)
    }
    return next
  }, [diff.hunks, rejectedIds])

  const resolvedBody = useMemo(
    () => applyDiffDecisions(diff, acceptedIds),
    [diff, acceptedIds],
  )

  const totalCount = diff.hunks.length
  const acceptedCount = acceptedIds.size
  const isStale = proposal.baseBody !== currentBody

  function toggleHunk(hunkId: string) {
    setRejectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(hunkId)) {
        next.delete(hunkId)
      } else {
        next.add(hunkId)
      }
      return next
    })
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
      {/* 顶部变更审核控制条 */}
      <div className="shrink-0 border-b border-[#E7E9F3] bg-white px-4 py-3 dark:border-[#23283B] dark:bg-[#161926]">
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#EEF0FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#5A6ACF] dark:bg-[#6366F1]/20 dark:text-[#A5B4FC]">
                <Sparkles className="size-3" />
                AI 变更提案待确认
              </span>
              <span className="font-mono text-[11px] text-[#8C8FA8]">
                <span className="text-[#027A48] dark:text-[#86EFAC]">
                  +{diff.addedCount}
                </span>{' '}
                /{' '}
                <span className="text-[#B42318] dark:text-[#FCA5A5]">
                  -{diff.removedCount}
                </span>{' '}
                · {totalCount} 处变更
              </span>
            </div>
            <p className="mt-1.5 text-[13px] font-semibold text-[#14152B] dark:text-[#F1F5F9]">
              {proposal.summary}
            </p>
            {proposal.operations.length > 0 ? (
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {proposal.operations
                  .slice(0, showOps ? undefined : 3)
                  .map((op, i) => (
                    <span
                      key={`${op.tool}-${i}`}
                      className="rounded-md border border-[#E7E9F3] bg-[#FAFBFF] px-2 py-0.5 text-[11px] text-[#565A78] dark:border-[#23283B] dark:bg-[#121521] dark:text-[#94A3B8]"
                    >
                      {formatOpLabel(op)}
                    </span>
                  ))}
                {proposal.operations.length > 3 ? (
                  <button
                    type="button"
                    onClick={() => setShowOps((v) => !v)}
                    className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#5A6ACF] hover:underline"
                  >
                    {showOps ? (
                      <>
                        收起
                        <ChevronUp className="size-3" />
                      </>
                    ) : (
                      <>
                        +{proposal.operations.length - 3} 项
                        <ChevronDown className="size-3" />
                      </>
                    )}
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* 接受 / 放弃操作按钮 */}
          <div className="flex shrink-0 items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={resolving}
              onClick={onReject}
              className="h-8 gap-1 rounded-lg border-[#E7E9F3] bg-white px-3 text-[12px] text-[#565A78] hover:border-[#F04438]/40 hover:bg-[#FEF3F2] hover:text-[#B42318]"
            >
              <X className="size-3.5" />
              放弃
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={resolving || (totalCount > 0 && acceptedCount === 0)}
              onClick={() =>
                onAccept({
                  resolvedBody,
                  acceptedCount,
                  totalCount,
                })
              }
              className="h-8 gap-1.5 rounded-lg bg-[#5A6ACF] px-3 text-[12px] font-semibold text-white hover:bg-[#4f5dbb]"
            >
              {resolving ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Check className="size-3.5" />
              )}
              {totalCount > 1 && acceptedCount < totalCount
                ? `采纳已选 (${acceptedCount}/${totalCount})`
                : '全部接受'}
            </Button>
          </div>
        </div>

        {/* 手改冲突提示 */}
        {isStale ? (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F79009]/35 bg-[#FFFAEB] px-3 py-2 text-[12px] text-[#B54708] dark:border-[#9A3412] dark:bg-[#431407]/50 dark:text-[#FDBA74]">
            <div className="flex min-w-0 flex-1 items-start gap-2">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
              <span>
                检测到你在提案生成后手动修改过正文。若继续采纳，系统会自动先将当前手改正文备份到修订历史；也可以直接基于最新正文重新生成提案。
              </span>
            </div>
            {onRegenerateOnLatest ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={resolving}
                onClick={onRegenerateOnLatest}
                className="h-7 shrink-0 gap-1 rounded-lg border-[#F79009]/40 bg-white px-2.5 text-[11.5px] font-semibold text-[#B54708] hover:bg-[#FEF0C7] dark:bg-[#161926] dark:text-[#FDBA74]"
              >
                <RefreshCw className="size-3" />
                基于最新正文重生成
              </Button>
            ) : null}
          </div>
        ) : null}

        {/* 子视图切换 & 批量勾选 */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F2F8] pt-2.5 dark:border-[#1E2436]">
          <div className="flex items-center gap-1 rounded-lg border border-[#E7E9F3] bg-[#F6F7FB] p-0.5 dark:border-[#23283B] dark:bg-[#0F111A]">
            <button
              type="button"
              onClick={() => setSubView('diff')}
              className={cn(
                'inline-flex h-6 items-center gap-1 rounded-md px-2.5 text-[11px] font-semibold transition-colors',
                subView === 'diff'
                  ? 'bg-white text-[#5A6ACF] shadow-2xs dark:bg-[#161926] dark:text-[#A5B4FC]'
                  : 'text-[#565A78] hover:text-[#14152B]',
              )}
            >
              <GitCompareArrows className="size-3" />
              逐块对比
            </button>
            <button
              type="button"
              onClick={() => setSubView('preview')}
              className={cn(
                'inline-flex h-6 items-center gap-1 rounded-md px-2.5 text-[11px] font-semibold transition-colors',
                subView === 'preview'
                  ? 'bg-white text-[#5A6ACF] shadow-2xs dark:bg-[#161926] dark:text-[#A5B4FC]'
                  : 'text-[#565A78] hover:text-[#14152B]',
              )}
            >
              <Eye className="size-3" />
              改后排版预览
            </button>
          </div>

          {subView === 'diff' && totalCount > 1 ? (
            <div className="flex items-center gap-2 text-[11px]">
              <span className="text-[#8C8FA8]">
                已勾选 {acceptedCount}/{totalCount} 处
              </span>
              <button
                type="button"
                onClick={() => setRejectedIds(new Set())}
                className="font-medium text-[#5A6ACF] hover:underline"
              >
                全选
              </button>
              <span className="text-[#E7E9F3]">|</span>
              <button
                type="button"
                onClick={() => setRejectedIds(new Set(diff.hunks.map((h) => h.id)))}
                className="font-medium text-[#565A78] hover:underline"
              >
                全不选
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {/* 内容区：Diff 块列表 或 实时合入后的排版预览 */}
      <div className="pane-scroll flex-1 overflow-y-auto p-4 sm:p-5">
        {subView === 'diff' ? (
          <div className="mx-auto max-w-[740px]">
            <ResumeDiffBlocks
              diff={diff}
              interactive
              acceptedHunkIds={acceptedIds}
              onToggleHunk={toggleHunk}
            />
          </div>
        ) : (
          <ResumePreview body={resolvedBody} templateId={templateId} />
        )}
      </div>
    </div>
  )
}
