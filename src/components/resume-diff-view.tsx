'use client'

import {
  AlertTriangle,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Eye,
  GitCompareArrows,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { ResumePreview } from '@/components/resume-preview'
import { Button } from '@/components/ui/button'
import type { TemplateId } from '@/lib/constants'
import {
  applyDiffDecisions,
  computeResumeDiff,
  type DiffHunk,
  type InlineDiffToken,
  type ResumeDiffResult,
} from '@/lib/resume-diff'
import type { ResumeProposal, ResumeProposalOp } from '@/lib/types'
import { cn } from '@/lib/utils'

function formatOpLabel(op: ResumeProposalOp): string {
  if (op.tool === 'replaceResumeSnippet') return '局部微调'
  if (op.tool === 'updateSection') {
    return op.target ? `更新章节 · ${op.target}` : '更新章节'
  }
  return '整篇生成/重构'
}

function InlineTokens({
  tokens,
  fallback,
  kind,
}: {
  tokens: InlineDiffToken[] | null
  fallback: string
  kind: 'removed' | 'added'
}) {
  if (!tokens) {
    return <>{fallback || ' '}</>
  }
  return (
    <>
      {tokens.map((token, idx) => {
        if (token.type === 'equal') {
          return <span key={idx}>{token.text}</span>
        }
        return (
          <mark
            key={idx}
            className={cn(
              'rounded-[3px] px-0.5 text-inherit',
              kind === 'removed'
                ? 'bg-[#FDA29B]/55 dark:bg-[#991b1b]/70'
                : 'bg-[#6CE9A6]/55 dark:bg-[#166534]/75',
            )}
          >
            {token.text}
          </mark>
        )
      })}
    </>
  )
}

function ContextBlock({
  lines,
  isFirst,
  isLast,
}: {
  lines: string[]
  isFirst: boolean
  isLast: boolean
}) {
  const [expanded, setExpanded] = useState(false)
  const shouldFold = !expanded && lines.length > 6

  if (!shouldFold) {
    return (
      <div className="rounded-xl border border-[#E7E9F3]/70 bg-white/70 px-3 py-1.5 font-mono text-[12px] leading-6 text-[#565A78] dark:border-[#23283B] dark:bg-[#161926]/60 dark:text-[#94A3B8]">
        {lines.map((line, i) => (
          <div key={i} className="whitespace-pre-wrap break-words">
            <span className="mr-2.5 inline-block w-3 select-none text-center text-[#8C8FA8]/60">
              {' '}
            </span>
            {line || ' '}
          </div>
        ))}
      </div>
    )
  }

  const headCount = isFirst ? 1 : 2
  const tailCount = isLast ? 1 : 2
  const head = lines.slice(0, headCount)
  const tail = lines.slice(lines.length - tailCount)
  const hiddenCount = lines.length - headCount - tailCount

  return (
    <div className="overflow-hidden rounded-xl border border-[#E7E9F3]/70 bg-white/70 font-mono text-[12px] leading-6 text-[#565A78] dark:border-[#23283B] dark:bg-[#161926]/60 dark:text-[#94A3B8]">
      <div className="px-3 py-1">
        {head.map((line, i) => (
          <div key={`h-${i}`} className="whitespace-pre-wrap break-words">
            <span className="mr-2.5 inline-block w-3 select-none text-center text-[#8C8FA8]/60">
              {' '}
            </span>
            {line || ' '}
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={() => setExpanded(true)}
        className="flex w-full items-center justify-center gap-1.5 border-y border-dashed border-[#E7E9F3] bg-[#FAFBFF] py-1 font-sans text-[11px] font-medium text-[#5A6ACF] transition-colors hover:bg-[#EEF0FF] dark:border-[#23283B] dark:bg-[#121521] dark:text-[#A5B4FC] dark:hover:bg-[#1E2436]"
      >
        <ChevronDown className="size-3.5" />
        展开中间 {hiddenCount} 行未改动内容
      </button>
      <div className="px-3 py-1">
        {tail.map((line, i) => (
          <div key={`t-${i}`} className="whitespace-pre-wrap break-words">
            <span className="mr-2.5 inline-block w-3 select-none text-center text-[#8C8FA8]/60">
              {' '}
            </span>
            {line || ' '}
          </div>
        ))}
      </div>
    </div>
  )
}

function HunkCard({
  hunk,
  interactive,
  accepted,
  onToggle,
}: {
  hunk: DiffHunk
  interactive: boolean
  accepted: boolean
  onToggle?: () => void
}) {
  return (
    <div
      className={cn(
        'overflow-hidden rounded-xl border transition-all',
        !interactive || accepted
          ? 'border-[#5A6ACF]/30 bg-white shadow-[0_1px_4px_rgba(20,21,43,.04)] dark:border-[#6366F1]/35 dark:bg-[#161926]'
          : 'border-[#E7E9F3] bg-white/80 opacity-80 dark:border-[#23283B] dark:bg-[#161926]/70',
      )}
    >
      {/* Hunk Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E9F3] bg-[#FAFBFF] px-3 py-2 dark:border-[#23283B] dark:bg-[#121521]">
        <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
          <span className="rounded-md bg-[#EEF0FF] px-2 py-0.5 text-[11px] font-semibold text-[#5A6ACF] dark:bg-[#6366F1]/20 dark:text-[#A5B4FC]">
            {hunk.section}
          </span>
          <span className="font-semibold text-[#14152B] dark:text-[#F1F5F9]">
            变更 #{hunk.index + 1}
          </span>
          <span className="font-mono text-[11px] text-[#8C8FA8]">
            {hunk.addedLines.length > 0 ? (
              <span className="mr-1.5 text-[#027A48] dark:text-[#86EFAC]">
                +{hunk.addedLines.length}
              </span>
            ) : null}
            {hunk.removedLines.length > 0 ? (
              <span className="text-[#B42318] dark:text-[#FCA5A5]">
                -{hunk.removedLines.length}
              </span>
            ) : null}
          </span>
        </div>

        {interactive && onToggle ? (
          <button
            type="button"
            onClick={onToggle}
            className={cn(
              'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors',
              accepted
                ? 'border-[#12B76A]/35 bg-[#ECFDF3] text-[#027A48] hover:bg-[#D1FADF] dark:border-[#166534] dark:bg-[#052E16] dark:text-[#86EFAC]'
                : 'border-[#E7E9F3] bg-white text-[#565A78] hover:border-[#5A6ACF]/40 hover:text-[#14152B] dark:border-[#23283B] dark:bg-[#161926] dark:text-[#94A3B8]',
            )}
          >
            {accepted ? (
              <>
                <Check className="size-3" />
                采纳此变更
              </>
            ) : (
              <>
                <RotateCcw className="size-3" />
                保留原文
              </>
            )}
          </button>
        ) : null}
      </div>

      {/* Diff Lines */}
      <div className="divide-y divide-[#F1F2F8] font-mono text-[12.5px] leading-6 dark:divide-[#1E2436]">
        {hunk.removedLines.map((line, i) => (
          <div
            key={`del-${i}`}
            className={cn(
              'flex px-3 py-0.5 transition-opacity',
              interactive && !accepted
                ? 'bg-[#EEF0FF]/45 text-[#14152B] dark:bg-[#1E2436]/70 dark:text-[#F1F5F9]'
                : 'bg-[#FEF3F2] text-[#912018] dark:bg-[#450A0A]/45 dark:text-[#FECACA]',
            )}
          >
            <span className="mr-2.5 w-3 shrink-0 select-none text-center font-bold opacity-75">
              {interactive && !accepted ? '·' : '-'}
            </span>
            <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">
              <InlineTokens
                tokens={hunk.removedInline[i]}
                fallback={line}
                kind="removed"
              />
            </span>
          </div>
        ))}

        {hunk.addedLines.map((line, i) => (
          <div
            key={`add-${i}`}
            className={cn(
              'flex px-3 py-0.5 transition-opacity',
              interactive && !accepted
                ? 'bg-[#F6F7FB] text-[#8C8FA8] line-through opacity-55 dark:bg-[#0F111A] dark:text-[#64748B]'
                : 'bg-[#ECFDF3] text-[#05603A] dark:bg-[#052E16]/50 dark:text-[#BBF7D0]',
            )}
          >
            <span className="mr-2.5 w-3 shrink-0 select-none text-center font-bold opacity-75">
              +
            </span>
            <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">
              <InlineTokens
                tokens={hunk.addedInline[i]}
                fallback={line}
                kind="added"
              />
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function ResumeDiffBlocks({
  diff,
  interactive = false,
  acceptedHunkIds,
  onToggleHunk,
}: {
  diff: ResumeDiffResult
  interactive?: boolean
  acceptedHunkIds?: ReadonlySet<string>
  onToggleHunk?: (hunkId: string) => void
}) {
  if (!diff.hasChanges) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#E7E9F3] bg-white px-6 py-12 text-center dark:border-[#23283B] dark:bg-[#161926]">
        <CheckCheck className="mb-2 size-6 text-[#12B76A]" />
        <p className="text-[13px] font-semibold text-[#14152B] dark:text-[#F1F5F9]">
          两版正文内容完全一致
        </p>
        <p className="mt-1 text-[12px] text-[#8C8FA8]">
          没有检测到任何文本行差异。
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-2.5">
      {diff.segments.map((segment, index) => {
        if (segment.type === 'context') {
          return (
            <ContextBlock
              key={`ctx-${segment.oldStartLine}-${index}`}
              lines={segment.lines}
              isFirst={index === 0}
              isLast={index === diff.segments.length - 1}
            />
          )
        }
        const accepted = acceptedHunkIds
          ? acceptedHunkIds.has(segment.hunk.id)
          : true
        return (
          <HunkCard
            key={segment.hunk.id}
            hunk={segment.hunk}
            interactive={interactive}
            accepted={accepted}
            onToggle={
              onToggleHunk ? () => onToggleHunk(segment.hunk.id) : undefined
            }
          />
        )
      })}
    </div>
  )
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

  function selectAll() {
    setRejectedIds(new Set())
  }

  function deselectAll() {
    setRejectedIds(new Set(diff.hunks.map((h) => h.id)))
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
                {proposal.operations.slice(0, showOps ? undefined : 3).map((op, i) => (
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
                onClick={selectAll}
                className="font-medium text-[#5A6ACF] hover:underline"
              >
                全选
              </button>
              <span className="text-[#E7E9F3]">|</span>
              <button
                type="button"
                onClick={deselectAll}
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
