'use client'

import type { ChatStatus, UIMessage } from 'ai'
import {
  AlertCircle,
  ArrowUp,
  ArrowUpRight,
  BookUser,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  GitCompareArrows,
  KeyRound,
  Loader2,
  MessageSquareQuote,
  PanelRightClose,
  PanelRightOpen,
  Pencil,
  RefreshCw,
  Sparkles,
  Square,
  Tag,
  Target,
  Wand2,
  X,
} from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type ComponentPropsWithoutRef } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { toast } from 'sonner'
import { AppFrameNavButtons } from '@/components/app-frame'
import { BrandMark } from '@/components/brand-logo'
import {
  ChatQuoteComposer,
  type ChatQuoteComposerHandle,
} from '@/components/chat-quote-composer'
import { JdDiagnosisCard } from '@/components/jd-diagnosis-card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
  composeMessageWithQuotes,
  parseUserMessageQuotes,
} from '@/lib/resume-copilot'
import {
  DEFAULT_INTERVIEW_PROGRESS,
  countCompletedInterviewDimensions,
  extractLatestInterviewProgress,
} from '@/lib/resume-interview'
import { type OverviewSummary } from '@/lib/resume-overview'
import type {
  InterviewDimensionStatus,
  InterviewProgress,
  JdOptimizationItem,
  PersistedResumeToolPart,
  ResumeJdDiagnosis,
  ResumeMessageMetadata,
  SelectedResumeQuote,
} from '@/lib/types'
import { cn } from '@/lib/utils'

const CREATE_SUGGESTIONS = [
  '请一步步采访我，帮我从零生成完整简历',
  '我是应届生，请帮我挖掘实习与课程项目亮点',
  '我有目标岗位 JD，请结合岗位要求提问并定制简历',
] as const

const POLISH_SUGGESTIONS = [
  '通读当前简历，给出整体诊断与具体改写建议',
  '用 STAR 法则和量化指标强化我的工作与项目经历',
  '精简冗长表述，提炼更有说服力的个人总结',
] as const

const QUOTE_QUICK_ACTIONS = [
  {
    label: 'STAR 法则强化',
    instruction: '请用 STAR 法则重写以上引用片段，突出行动与结果，不编造未提供的数据。',
  },
  {
    label: '精简提炼亮点',
    instruction: '请精简以上引用片段的冗余表述，使其更紧凑有力、重点突出。',
  },
  {
    label: '补充量化指标',
    instruction: '请优化以上引用片段并标出可量化的关键指标占位符（如 [X]%），同时告诉我需要补充哪些真实数据。',
  },
] as const

const MULTI_QUOTE_QUICK_ACTION = {
  label: '统筹合并 / 统一风格',
  instruction:
    '请统筹审视以上多处引用片段，消除重复表述并统一动作动词力度与叙事风格，逐处调用 replaceResumeSnippet 生成变更提案。',
} as const

const OVERVIEW_CREATE_ACTIONS = [
  {
    label: '基于概况起草完整简历',
    instruction: '请读取我的个人中心「简历概况」，帮我整理起草一份结构清晰的完整简历初稿。',
  },
  {
    label: '按目标岗位筛选概况生成',
    instruction: '请先读取我的「简历概况」，询问我的目标岗位后，筛选最匹配的经历为我定制简历。',
  },
] as const

const OVERVIEW_POLISH_ACTIONS = [
  {
    label: '挑选相关项目补充',
    instruction: '请读取我的「简历概况」，挑选与当前简历方向最契合的项目经历润色后补充进来。',
  },
  {
    label: '核对补全遗漏经历/技能',
    instruction: '请对照我的「简历概况」检查当前简历是否有遗漏的重要工作经历、教育背景或技能，并给出补充建议。',
  },
] as const

function summarizeInlineSnippet(text: string, maxChars = 24): string {
  const singleLine = text.replace(/\s+/g, ' ').trim()
  if (singleLine.length <= maxChars) return singleLine
  return `${singleLine.slice(0, maxChars)}...`
}

function UserMessageBubble({
  text,
  canAct,
  onEditSubmit,
}: {
  text: string
  canAct: boolean
  onEditSubmit: (nextFullText: string) => void
}) {
  const { hasOverviewRef, quotes, quotePrefix, body } =
    parseUserMessageQuotes(text)
  const hasAttachments = hasOverviewRef || quotes.length > 0
  const [editing, setEditing] = useState(false)
  const [editDraft, setEditDraft] = useState(body || text)
  const [copied, setCopied] = useState(false)
  const [expandedQuoteIdx, setExpandedQuoteIdx] = useState<number | null>(null)

  function startEdit() {
    setEditDraft(hasAttachments ? body : text)
    setEditing(true)
  }

  function submitEdit() {
    const trimmed = editDraft.trim()
    if (!trimmed) return
    const nextFullText = hasAttachments ? `${quotePrefix}${trimmed}` : trimmed
    setEditing(false)
    onEditSubmit(nextFullText)
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(hasAttachments ? body || text : text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // clipboard unavailable
    }
  }

  if (editing) {
    return (
      <div className="w-full max-w-[88%] rounded-2xl border border-[#5A6ACF]/45 bg-white p-3 shadow-sm dark:border-[#6366F1]/50 dark:bg-[#161926]">
        {hasOverviewRef ? (
          <div className="mb-2 inline-flex items-center gap-1 rounded-full border border-[#5A6ACF]/25 bg-[#EEF0FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#5A6ACF]">
            <BookUser className="size-3" />
            <span>@简历概况</span>
          </div>
        ) : null}
        {quotes.length > 0 ? (
          <div className="mb-2 space-y-1">
            {quotes.map((quote, index) => (
              <div
                key={`${quote.header}-${index}`}
                className="rounded-lg border border-[#E7E9F3] bg-[#FAFBFF] px-2.5 py-1 text-[11.5px] text-[#565A78] dark:border-[#23283B] dark:bg-[#121521]"
              >
                <span className="font-semibold text-[#5A6ACF]">
                  {quote.header}
                </span>
                <p className="mt-0.5 line-clamp-2 font-mono text-[11px]">
                  {quote.snippet}
                </p>
              </div>
            ))}
          </div>
        ) : null}
        <textarea
          rows={3}
          value={editDraft}
          onChange={(event) => setEditDraft(event.target.value)}
          onKeyDown={(event) => {
            if (
              event.key === 'Enter' &&
              (event.metaKey || event.ctrlKey) &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault()
              submitEdit()
            } else if (event.key === 'Escape') {
              setEditing(false)
            }
          }}
          autoFocus
          className="w-full resize-none rounded-xl border border-[#E7E9F3] bg-[#FAFBFF] px-3 py-2 text-[13.5px] leading-relaxed text-[#14152B] outline-none focus:border-[#5A6ACF] dark:border-[#23283B] dark:bg-[#0F111A] dark:text-[#F1F5F9]"
        />
        <div className="mt-2 flex items-center justify-end gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setEditing(false)}
            className="h-7 rounded-lg px-2.5 text-[12px]"
          >
            取消
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!editDraft.trim()}
            onClick={submitEdit}
            className="h-7 rounded-lg bg-[#5A6ACF] px-3 text-[12px] text-white hover:bg-[#4f5dbb]"
          >
            保存并重发
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="group flex max-w-[85%] flex-col items-end">
      {!hasAttachments ? (
        <div className="rounded-2xl rounded-br-sm bg-[#5A6ACF] px-4 py-2.5 text-[14px] leading-relaxed whitespace-pre-wrap text-white shadow-xs">
          {text}
        </div>
      ) : (
        <div className="space-y-2 rounded-2xl rounded-br-sm bg-[#5A6ACF] px-4 py-2.5 text-[14px] leading-relaxed text-white shadow-xs">
          {hasOverviewRef ? (
            <div className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-white/15 px-2.5 py-0.5 text-[11.5px] font-medium text-white">
              <BookUser className="size-3 shrink-0" />
              <span>@简历概况</span>
            </div>
          ) : null}
          {quotes.length > 0 ? (
            <div className="space-y-1.5">
              {/* 发送后的多处引用采用紧凑内联芯片样式，点击任意芯片展开完整原文 */}
              <div className="flex flex-wrap items-center gap-1.5">
                {quotes.map((quote, index) => {
                  const isOpen = expandedQuoteIdx === index
                  return (
                    <button
                      key={`${quote.header}-${index}`}
                      type="button"
                      onClick={() =>
                        setExpandedQuoteIdx((curr) =>
                          curr === index ? null : index,
                        )
                      }
                      title="点击展开/收起引用原文"
                      className={cn(
                        'inline-flex max-w-full items-center gap-1 rounded-lg border px-2 py-0.5 text-left text-[11.5px] transition-colors',
                        isOpen
                          ? 'border-white/50 bg-white/25 text-white'
                          : 'border-white/20 bg-white/12 text-white/95 hover:bg-white/20',
                      )}
                    >
                      <MessageSquareQuote className="size-3 shrink-0 text-white/80" />
                      <span className="shrink-0 font-semibold">
                        {quote.header}
                      </span>
                      <span className="truncate text-white/80">
                        &ldquo;{summarizeInlineSnippet(quote.snippet, quotes.length > 1 ? 16 : 24)}&rdquo;
                      </span>
                    </button>
                  )
                })}
              </div>
              {expandedQuoteIdx !== null && quotes[expandedQuoteIdx] ? (
                <pre className="max-h-36 overflow-y-auto rounded-xl border border-white/20 bg-black/15 px-2.5 py-2 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap text-white/95">
                  {quotes[expandedQuoteIdx].snippet}
                </pre>
              ) : null}
            </div>
          ) : null}
          {body ? <div className="whitespace-pre-wrap">{body}</div> : null}
        </div>
      )}

      {canAct ? (
        <div className="mt-1 flex items-center gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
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
          <button
            type="button"
            onClick={startEdit}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[#8C8FA8] transition-colors hover:bg-white hover:text-[#5A6ACF] dark:hover:bg-[#1E2436]"
          >
            <Pencil className="size-3" />
            编辑重发
          </button>
        </div>
      ) : null}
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

const markdownComponents = {
  table: ({ children, ...props }: ComponentPropsWithoutRef<'table'>) => (
    <div className="agent-chat-table-wrap">
      <table {...props}>{children}</table>
    </div>
  ),
}

type ResumeToolType =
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

type ResumeToolPart = {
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

function extractResumeToolParts(message: UIMessage): ResumeToolPart[] {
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

  // Fallback to persisted tool card metadata after page reload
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

const INTERVIEW_DIMENSIONS: readonly {
  key: 'basics' | 'experience' | 'education' | 'skills'
  label: string
  promptHint: string
}[] = [
  { key: 'basics', label: '基本信息', promptHint: '补充基本信息（姓名/城市/联系方式/目标岗位）：' },
  { key: 'experience', label: '工作/项目', promptHint: '补充一段核心工作或项目经历：' },
  { key: 'education', label: '教育', promptHint: '补充教育背景（学校/学历/专业/时间）：' },
  { key: 'skills', label: '技能', promptHint: '补充核心技能与工具栈：' },
]

function InterviewProgressBar({
  progress,
  busy,
  onPickDimension,
  onGenerateDraft,
}: {
  progress: InterviewProgress
  busy: boolean
  onPickDimension: (promptHint: string) => void
  onGenerateDraft: () => void
}) {
  const { completed, total } = countCompletedInterviewDimensions(progress)

  function renderStatusTag(
    status: InterviewDimensionStatus,
    detail?: string,
  ): { text: string; className: string } {
    if (status === 'done') {
      return {
        text: detail || '✓',
        className:
          'border-[#A6F4C5] bg-[#ECFDF3] text-[#027A48] dark:border-[#166534] dark:bg-[#052E16] dark:text-[#86EFAC]',
      }
    }
    if (status === 'partial') {
      return {
        text: detail || '进行中',
        className:
          'border-[#5A6ACF]/35 bg-[#EEF0FF] text-[#5A6ACF] dark:border-[#6366F1]/45 dark:bg-[#1E2436] dark:text-[#A5B4FC]',
      }
    }
    if (status === 'skipped') {
      return {
        text: '跳过',
        className:
          'border-[#E7E9F3] bg-[#F6F7FB] text-[#8C8FA8] dark:border-[#23283B] dark:bg-[#121521] dark:text-[#64748B]',
      }
    }
    return {
      text: detail || '待补充',
      className:
        'border-[#E7E9F3] bg-white text-[#565A78] hover:border-[#5A6ACF]/40 hover:text-[#5A6ACF] dark:border-[#23283B] dark:bg-[#161926] dark:text-[#94A3B8]',
    }
  }

  return (
    <div className="shrink-0 border-b border-[#E7E9F3] bg-white/85 px-3 py-2 backdrop-blur-xs sm:px-5 dark:border-[#23283B] dark:bg-[#161926]/85">
      <div className="mx-auto flex w-full max-w-2xl flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-[#8C8FA8]">
            采访进度 {completed}/{total}
          </span>
          {progress.targetRole ? (
            <span className="inline-flex items-center rounded-full bg-[#EEF0FF] px-2 py-0.5 text-[11px] font-semibold text-[#5A6ACF] dark:bg-[#1E2436] dark:text-[#A5B4FC]">
              目标：{progress.targetRole}
            </span>
          ) : null}
          {INTERVIEW_DIMENSIONS.map((dim) => {
            const status = progress[dim.key]
            const detail =
              dim.key === 'experience' ? progress.experienceDetail : undefined
            const badge = renderStatusTag(status, detail)
            const clickable =
              !busy && (status === 'pending' || status === 'partial')
            return (
              <button
                key={dim.key}
                type="button"
                disabled={!clickable}
                title={
                  clickable
                    ? `点击快速补充「${dim.label}」`
                    : `${dim.label}：${badge.text}`
                }
                onClick={() => clickable && onPickDimension(dim.promptHint)}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors disabled:cursor-default',
                  badge.className,
                )}
              >
                <span>{dim.label}</span>
                <span className="font-mono text-[10.5px] font-semibold">
                  {badge.text}
                </span>
              </button>
            )
          })}
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={onGenerateDraft}
          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#5A6ACF]/30 bg-[#EEF0FF]/70 px-2.5 py-0.5 text-[11px] font-semibold text-[#5A6ACF] transition-colors hover:bg-[#5A6ACF] hover:text-white disabled:opacity-45 dark:border-[#6366F1]/40 dark:bg-[#1E2436] dark:text-[#A5B4FC]"
        >
          <Sparkles className="size-3" />
          <span>直接生成初稿</span>
        </button>
      </div>
    </div>
  )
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

function ResumeToolCard({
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
  const bottomRef = useRef<HTMLDivElement>(null)
  const composerRef = useRef<ChatQuoteComposerHandle>(null)
  const appliedPrefillIdRef = useRef<number | null>(null)

  const busy = status === 'submitted' || status === 'streaming'
  const lastMessage = messages.at(-1)
  const waitingForAssistantBubble =
    status === 'submitted' && lastMessage?.role === 'user'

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
      orderedQuotes ?? composerRef.current?.getPayload().quotes ?? quotedSelections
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

  const suggestions = emptyBody ? CREATE_SUGGESTIONS : POLISH_SUGGESTIONS
  const overviewQuickActions = emptyBody
    ? OVERVIEW_CREATE_ACTIONS
    : OVERVIEW_POLISH_ACTIONS
  const latestInterviewProgress = extractLatestInterviewProgress(messages)
  const showInterviewProgress =
    emptyBody && configured && !activeProposalId && messages.length > 0

  function handlePrefillDimension(promptHint: string) {
    composerRef.current?.appendLine(promptHint)
  }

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
          onPickDimension={handlePrefillDimension}
          onGenerateDraft={() =>
            handleSend(
              '目前提供的信息已经够了，请先帮我生成一版符合规范的完整中文简历初稿；缺少的具体指标可以用占位符标出，并在回复中列出需要我补充的真实数据。',
            )
          }
        />
      ) : null}

      {/* 对话消息流 */}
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
                还没有保存模型密钥。你仍可在右侧直接编辑 Markdown 源码或导出简历，配置模型后即可使用 AI 采访创建与智能润色。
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
                      handleSend(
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
                      handleSend(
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
                    onClick={() => handleSend(promptText)}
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
                <div
                  key={message.id}
                  className="group flex items-start gap-3"
                >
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

                    {configured && !busy && (text.trim() || toolParts.length > 0) ? (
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
                  {chatError?.message || '本次生成失败，请检查模型配置或网络后重试'}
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

      {/* 底部元宝式悬浮输入舱 */}
      <div className="shrink-0 px-4 pt-1 pb-4 sm:px-6">
        <form
          className="mx-auto w-full max-w-2xl"
          onSubmit={(event) => {
            event.preventDefault()
            handleSubmitComposer()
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
                    onClick={() => setAttachOverview(false)}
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
                        onClick={() => handleSend(action.instruction, true)}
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
              onContentChange={({ hasText }) => setDraftHasText(hasText)}
              onSubmit={handleSubmitComposer}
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
                          onClick={() => handleSend(action.instruction)}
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
                            handleSend(MULTI_QUOTE_QUICK_ACTION.instruction)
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
                        onClick={handleToggleOverviewRef}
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
        </form>
      </div>

      <style>{`
        .agent-chat-md h1,
        .agent-chat-md h2,
        .agent-chat-md h3,
        .agent-chat-md h4 {
          font-weight: 700;
          margin: 0.55em 0 0.3em;
          color: #14152B;
        }
        .agent-chat-md strong {
          font-weight: 700;
          color: #14152B;
        }
        .agent-chat-md p {
          margin: 0.35em 0;
        }
        .agent-chat-md p:first-child {
          margin-top: 0;
        }
        .agent-chat-md p:last-child {
          margin-bottom: 0;
        }
        .agent-chat-md ul, .agent-chat-md ol {
          margin: 0.4em 0 0.4em 1.25em;
        }
        .agent-chat-md ul {
          list-style-type: disc;
        }
        .agent-chat-md ol {
          list-style-type: decimal;
        }
        .agent-chat-md li {
          margin: 0.2em 0;
        }
        .agent-chat-md code {
          background: #F6F7FB;
          border: 1px solid #E7E9F3;
          color: #14152B;
          border-radius: 4px;
          padding: 0.1em 0.35em;
          font-size: 12.5px;
        }
        .agent-chat-md pre {
          background: #F6F7FB;
          border: 1px solid #E7E9F3;
          color: #14152B;
          border-radius: 8px;
          padding: 0.65em 0.85em;
          overflow-x: auto;
          margin: 0.5em 0;
        }
        .agent-chat-md pre code {
          background: transparent;
          border: 0;
          padding: 0;
          color: inherit;
        }
        .agent-chat-md hr {
          border: 0;
          height: 1px;
          background: rgba(20, 21, 43, 0.07);
          margin: 0.85em 0;
        }
        .agent-chat-table-wrap {
          margin: 0.65em 0;
          overflow-x: auto;
          border: 1px solid #E7E9F3;
          border-radius: 10px;
          background: #FFFFFF;
        }
        .agent-chat-md table {
          width: 100%;
          border-collapse: collapse;
          font-size: 13px;
          line-height: 1.55;
        }
        .agent-chat-md th,
        .agent-chat-md td {
          padding: 0.55rem 0.75rem;
          text-align: left;
          vertical-align: middle;
          border-right: 1px solid #E7E9F3;
          border-bottom: 1px solid #E7E9F3;
          min-width: 6.5rem;
          color: #14152B;
        }
        .agent-chat-md th:last-child,
        .agent-chat-md td:last-child {
          border-right: 0;
        }
        .agent-chat-md tbody tr:last-child td {
          border-bottom: 0;
        }
        .agent-chat-md thead th {
          background: #F6F7FB;
          font-weight: 600;
          color: #14152B;
          white-space: nowrap;
        }
        .agent-chat-md tbody tr {
          background: #FFFFFF;
        }
        .agent-chat-md tbody tr:nth-child(even) {
          background: #FAFBFF;
        }

        .dark .agent-chat-md h1,
        .dark .agent-chat-md h2,
        .dark .agent-chat-md h3,
        .dark .agent-chat-md h4,
        .dark .agent-chat-md strong {
          color: #F8FAFC;
        }
        .dark .agent-chat-md code {
          background: #1E2436;
          border-color: #2B324B;
          color: #E2E8F0;
        }
        .dark .agent-chat-md pre {
          background: #0F111A;
          border-color: #252B40;
          color: #E2E8F0;
        }
        .dark .agent-chat-md hr {
          background: rgba(255, 255, 255, 0.06);
        }
        .dark .agent-chat-table-wrap {
          background: #121521;
          border-color: #252B40;
        }
        .dark .agent-chat-md thead th {
          background: #1B2032;
          color: #F1F5F9;
          border-color: #252B40;
        }
        .dark .agent-chat-md td {
          color: #E2E8F0;
          border-color: #252B40;
        }
        .dark .agent-chat-md tbody tr {
          background: #121521;
        }
        .dark .agent-chat-md tbody tr:nth-child(even) {
          background: #161A29;
        }
      `}</style>
    </div>
  )
}
