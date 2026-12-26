'use client'

import { Sparkles } from 'lucide-react'
import { countCompletedInterviewDimensions } from '@/lib/resume-interview'
import type { InterviewDimensionStatus, InterviewProgress } from '@/lib/types'
import { cn } from '@/lib/utils'

const INTERVIEW_DIMENSIONS: readonly {
  key: 'basics' | 'experience' | 'education' | 'skills'
  label: string
  promptHint: string
}[] = [
  {
    key: 'basics',
    label: '基本信息',
    promptHint: '补充基本信息（姓名/城市/联系方式/目标岗位）：',
  },
  {
    key: 'experience',
    label: '工作/项目',
    promptHint: '补充一段核心工作或项目经历：',
  },
  {
    key: 'education',
    label: '教育',
    promptHint: '补充教育背景（学校/学历/专业/时间）：',
  },
  { key: 'skills', label: '技能', promptHint: '补充核心技能与工具栈：' },
]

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

export function InterviewProgressBar({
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
