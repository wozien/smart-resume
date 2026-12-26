'use client'

import type { UIMessage } from 'ai'
import {
  AlertCircle,
  ArrowUpRight,
  BookUser,
  CheckCircle2,
  Eye,
  GitCompareArrows,
  Loader2,
  Square,
  Tag,
} from 'lucide-react'
import Link from 'next/link'
import { JdDiagnosisCard } from '@/components/jd-diagnosis-card'
import type {
  JdOptimizationItem,
  PersistedResumeToolPart,
  ResumeJdDiagnosis,
  ResumeMessageMetadata,
} from '@/lib/types'
import { cn } from '@/lib/utils'

export type ResumeToolType =
  | 'tool-writeResumeBody'
  | 'tool-updateSection'
  | 'tool-replaceResumeSnippet'
  | 'tool-updateResumeTitle'
  | 'tool-readUserOverview'
  | 'tool-saveJdDiagnosis'

const RESUME_TOOL_TYPES = new Set<string>([
  'tool-writeResumeBody',
  'tool-updateSection',
  'tool-replaceResumeSnippet',
  'tool-updateResumeTitle',
  'tool-readUserOverview',
  'tool-saveJdDiagnosis',
])

export type ResumeToolPart = {
  type: ResumeToolType
  toolCallId: string
  state: string
  input?: {
    markdown?: string
    section?: string
    content?: string
    oldText?: string
    newText?: string
    summary?: string
    title?: string
    purpose?: string
    sections?: string[]
  }
  output?: {
    ok?: boolean
    error?: string
    unchanged?: boolean
    summary?: string
    hunkCount?: number
    addedLines?: number
    removedLines?: number
    title?: string
    proposalId?: string
    empty?: boolean
    filledSections?: string[]
    diagnosis?: ResumeJdDiagnosis
  }
  errorText?: string
}

/**
 * 提取消息中的简历工具调用记录；页面刷新后自动回退到持久化在 metadata.toolParts 中的历史卡片。
 */
export function extractResumeToolParts(message: UIMessage): ResumeToolPart[] {
  const result: ResumeToolPart[] = []
  for (const part of message.parts) {
    const candidate = part as {
      type?: unknown
      toolCallId?: unknown
      state?: unknown
      input?: ResumeToolPart['input']
      output?: ResumeToolPart['output']
      errorText?: string
    }
    if (
      typeof candidate.type === 'string' &&
      RESUME_TOOL_TYPES.has(candidate.type) &&
      typeof candidate.toolCallId === 'string' &&
      typeof candidate.state === 'string'
    ) {
      result.push({
        type: candidate.type as ResumeToolType,
        toolCallId: candidate.toolCallId,
        state: candidate.state,
        input: candidate.input,
        output: candidate.output,
        errorText: candidate.errorText,
      })
    }
  }
  if (result.length > 0) return result

  const metadata = message.metadata as ResumeMessageMetadata | undefined
  if (Array.isArray(metadata?.toolParts) && metadata.toolParts.length > 0) {
    return metadata.toolParts
      .filter((part: PersistedResumeToolPart) => RESUME_TOOL_TYPES.has(part.type))
      .map((part: PersistedResumeToolPart) => ({
        type: part.type as ResumeToolType,
        toolCallId: part.toolCallId,
        state: part.state,
        input: part.input,
        output: part.output,
      }))
  }

  return result
}

function runningLabelForTool(part: ResumeToolPart): string {
  if (part.type === 'tool-saveJdDiagnosis') {
    return '正在对照目标 JD 生成匹配度诊断卡片…'
  }
  if (part.type === 'tool-readUserOverview') {
    return part.input?.purpose
      ? `正在读取个人中心「简历概况」：${part.input.purpose}…`
      : '正在按需读取个人中心「简历概况」…'
  }
  if (part.type === 'tool-replaceResumeSnippet') {
    return '正在生成局部微调提案…'
  }
  if (part.type === 'tool-updateSection') {
    return part.input?.section
      ? `正在重写「${part.input.section}」章节提案…`
      : '正在生成章节更新提案…'
  }
  if (part.type === 'tool-updateResumeTitle') {
    return '正在更新简历标题…'
  }
  return '正在撰写完整简历提案…'
}

function doneLabelForTool(part: ResumeToolPart): string {
  const summary = part.output?.summary ?? part.input?.summary
  if (part.type === 'tool-saveJdDiagnosis') {
    const score = part.output?.diagnosis?.score
    return typeof score === 'number'
      ? `已生成 JD 匹配度诊断（${score} 分）`
      : '已生成 JD 匹配度诊断'
  }
  if (part.type === 'tool-readUserOverview') {
    if (part.output?.empty) {
      return '已检索个人中心「简历概况」（暂无可用内容）'
    }
    return part.input?.purpose
      ? `已按需读取「简历概况」：${part.input.purpose}`
      : '已按需读取个人中心「简历概况」'
  }
  if (part.type === 'tool-updateResumeTitle') {
    const title = part.output?.title ?? part.input?.title
    return title ? `已更新简历标题为「${title}」` : '已更新简历标题'
  }
  if (part.output?.unchanged) {
    return '修改后与当前正文一致，未产生差异'
  }
  if (part.type === 'tool-replaceResumeSnippet') {
    return summary ? `已生成局部微调提案：${summary}` : '已生成局部微调提案'
  }
  if (part.type === 'tool-updateSection') {
    const sec = part.input?.section ? `「${part.input.section}」` : '章节'
    return summary ? `已生成${sec}更新提案：${summary}` : `已生成${sec}更新提案`
  }
  return summary ? `已生成简历提案：${summary}` : '已生成完整简历变更提案'
}

export function ResumeToolCard({
  part,
  isStreaming,
  activeProposalId,
  onInspectDiff,
  onInspectPreview,
  onExecuteJdChecklist,
  jdRewriteDisabled,
  jdRewriteDisabledReason,
}: {
  part: ResumeToolPart
  isStreaming: boolean
  activeProposalId: string | null
  onInspectDiff: () => void
  onInspectPreview: () => void
  onExecuteJdChecklist?: (
    items: JdOptimizationItem[],
    diagnosis: ResumeJdDiagnosis,
  ) => void
  jdRewriteDisabled?: boolean
  jdRewriteDisabledReason?: string
}) {
  const isPendingState =
    part.state === 'input-streaming' || part.state === 'input-available'
  const isRunning = isPendingState && isStreaming
  const isAbortedMidTool = isPendingState && !isStreaming
  const isToolFailure =
    part.state === 'output-error' || part.output?.ok === false
  const charCount =
    part.input?.markdown?.length ??
    part.input?.content?.length ??
    part.input?.newText?.length ??
    0

  const isActiveProposal =
    activeProposalId !== null &&
    (!part.output?.proposalId || part.output.proposalId === activeProposalId)

  const hasDiffStats =
    typeof part.output?.addedLines === 'number' &&
    typeof part.output?.removedLines === 'number' &&
    !part.output?.unchanged

  if (isAbortedMidTool) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-[#E7E9F3] bg-[#FAFBFF] px-3.5 py-2.5 text-[12.5px] text-[#565A78] dark:border-[#23283B] dark:bg-[#121521] dark:text-[#94A3B8]">
        <Square className="size-3 shrink-0 fill-current text-[#8C8FA8]" />
        <span>
          {part.type === 'tool-readUserOverview'
            ? '已中止读取个人中心「简历概况」'
            : part.type === 'tool-saveJdDiagnosis'
              ? '已中止 JD 匹配度诊断'
              : '已中止本次修改提案（未应用变更）'}
        </span>
      </div>
    )
  }

  if (isToolFailure) {
    const reason = part.errorText ?? part.output?.error ?? '请重试'
    return (
      <div className="flex items-center gap-2.5 rounded-xl border border-[#F04438]/30 bg-[#FEF3F2] px-3.5 py-2.5 text-[13px] text-[#B42318]">
        <AlertCircle className="size-4 shrink-0" />
        <span>
          {part.type === 'tool-readUserOverview'
            ? `读取简历概况失败：${reason}`
            : part.type === 'tool-saveJdDiagnosis'
              ? `JD 诊断未完成：${reason}`
              : `修改未命中：${reason}`}
        </span>
      </div>
    )
  }

  if (isRunning) {
    return (
      <div className="relative overflow-hidden rounded-xl border border-[#5A6ACF]/35 bg-[#EEF0FF]/70 px-3.5 py-2.5 text-[13px] text-[#14152B]">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Loader2 className="size-4 shrink-0 animate-spin text-[#5A6ACF]" />
            <span className="font-semibold text-[#5A6ACF]">
              {runningLabelForTool(part)}
            </span>
          </div>
          {charCount > 0 ? (
            <span className="font-mono text-[11px] text-[#565A78]">
              已生成 {charCount} 字
            </span>
          ) : null}
        </div>
      </div>
    )
  }

  if (part.type === 'tool-readUserOverview') {
    const isEmpty = part.output?.empty === true
    const detailText =
      part.output?.summary ??
      (part.output?.filledSections?.length
        ? part.output.filledSections.join(' · ')
        : undefined)
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E7E9F3] bg-white px-3.5 py-2 text-[12.5px] text-[#565A78] dark:border-[#23283B] dark:bg-[#161926] dark:text-[#94A3B8]">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <BookUser
            className={cn(
              'size-4 shrink-0',
              isEmpty ? 'text-[#8C8FA8]' : 'text-[#5A6ACF]',
            )}
          />
          <div className="min-w-0 flex-1">
            <span className="block truncate font-semibold text-[#14152B] dark:text-[#F1F5F9]">
              {doneLabelForTool(part)}
            </span>
            {detailText ? (
              <span className="mt-0.5 block truncate text-[11px] text-[#8C8FA8]">
                {detailText}
              </span>
            ) : null}
          </div>
        </div>
        {isEmpty ? (
          <Link
            href="/account?tab=overview"
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#EEF0FF] px-2.5 py-1 text-[11.5px] font-semibold text-[#5A6ACF] transition-colors hover:bg-[#5A6ACF] hover:text-white"
          >
            去填写概况
            <ArrowUpRight className="size-3" />
          </Link>
        ) : null}
      </div>
    )
  }

  if (part.type === 'tool-saveJdDiagnosis' && part.output?.diagnosis) {
    return (
      <JdDiagnosisCard
        diagnosis={part.output.diagnosis}
        compact
        rewriteDisabled={jdRewriteDisabled}
        rewriteDisabledReason={jdRewriteDisabledReason}
        onExecuteChecklist={onExecuteJdChecklist}
      />
    )
  }

  if (part.type === 'tool-updateResumeTitle') {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-[#E7E9F3] bg-white px-3.5 py-2 text-[12.5px] text-[#565A78]">
        <Tag className="size-3.5 shrink-0 text-[#5A6ACF]" />
        <span className="font-medium text-[#14152B]">
          {doneLabelForTool(part)}
        </span>
      </div>
    )
  }

  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-[13px]',
        isActiveProposal
          ? 'border-[#5A6ACF]/35 bg-[#EEF0FF]/65 dark:border-[#6366F1]/40 dark:bg-[#1E2436]'
          : 'border-[#E7E9F3] bg-white dark:border-[#23283B] dark:bg-[#161926]',
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2 text-[#14152B] dark:text-[#F1F5F9]">
        {isActiveProposal ? (
          <GitCompareArrows className="size-4 shrink-0 text-[#5A6ACF]" />
        ) : (
          <CheckCircle2 className="size-4 shrink-0 text-[#12B76A]" />
        )}
        <div className="min-w-0 flex-1">
          <span className="block truncate font-semibold">
            {doneLabelForTool(part)}
          </span>
          {hasDiffStats ? (
            <span className="mt-0.5 block font-mono text-[11px] text-[#8C8FA8]">
              <span className="text-[#027A48] dark:text-[#86EFAC]">
                +{part.output?.addedLines}
              </span>{' '}
              /{' '}
              <span className="text-[#B42318] dark:text-[#FCA5A5]">
                -{part.output?.removedLines}
              </span>
              {typeof part.output?.hunkCount === 'number'
                ? ` · ${part.output.hunkCount} 处变更`
                : ''}
            </span>
          ) : null}
        </div>
      </div>
      {!part.output?.unchanged ? (
        <button
          type="button"
          onClick={isActiveProposal ? onInspectDiff : onInspectPreview}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[12px] font-semibold text-[#5A6ACF] shadow-2xs ring-1 ring-[#E7E9F3] transition-colors hover:bg-[#EEF0FF] dark:bg-[#121521] dark:ring-[#23283B]"
        >
          {isActiveProposal ? (
            <>
              <GitCompareArrows className="size-3.5" />
              查看 Diff 确认
            </>
          ) : (
            <>
              <Eye className="size-3.5" />
              查看预览
            </>
          )}
        </button>
      ) : null}
    </div>
  )
}
