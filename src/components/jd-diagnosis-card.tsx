'use client'

import {
  AlertTriangle,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ListChecks,
  RefreshCw,
  Sparkles,
  Target,
} from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import type {
  JdOptimizationItem,
  JdOptimizationPriority,
  ResumeJdDiagnosis,
} from '@/lib/types'
import { cn } from '@/lib/utils'

const MAX_COLLAPSED_KEYWORDS = 12

const PRIORITY_STYLE: Record<
  JdOptimizationPriority,
  { label: string; className: string }
> = {
  high: {
    label: '高优先',
    className:
      'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA] dark:bg-[#450A0A]/60 dark:text-[#FCA5A5] dark:border-[#7F1D1D]',
  },
  medium: {
    label: '中优先',
    className:
      'bg-[#EEF0FF] text-[#5A6ACF] border-[#C7D2FE] dark:bg-[#1E2436] dark:text-[#A5B4FC] dark:border-[#3730A3]',
  },
  low: {
    label: '可选',
    className:
      'bg-[#F6F7FB] text-[#565A78] border-[#E7E9F3] dark:bg-[#121521] dark:text-[#94A3B8] dark:border-[#23283B]',
  },
}

const RELEVANCE_STYLE: Record<
  JdOptimizationPriority,
  { label: string; className: string }
> = {
  high: {
    label: '高相关',
    className:
      'bg-[#ECFDF3] text-[#027A48] dark:bg-[#052E16] dark:text-[#86EFAC]',
  },
  medium: {
    label: '中相关',
    className:
      'bg-[#EEF0FF] text-[#5A6ACF] dark:bg-[#1E2436] dark:text-[#A5B4FC]',
  },
  low: {
    label: '弱相关',
    className:
      'bg-[#FFFAEB] text-[#B54708] dark:bg-[#431407] dark:text-[#FDBA74]',
  },
}

function getScoreMeta(score: number) {
  if (score >= 80) {
    return {
      label: '高度匹配',
      ringClass:
        'border-[#12B76A]/35 bg-[#ECFDF3] text-[#027A48] dark:border-[#166534] dark:bg-[#052E16] dark:text-[#86EFAC]',
      barClass: 'bg-[#12B76A]',
    }
  }
  if (score >= 60) {
    return {
      label: '中等匹配',
      ringClass:
        'border-[#5A6ACF]/35 bg-[#EEF0FF] text-[#5A6ACF] dark:border-[#4338CA] dark:bg-[#1E2436] dark:text-[#A5B4FC]',
      barClass: 'bg-[#5A6ACF]',
    }
  }
  return {
    label: '待重点优化',
    ringClass:
      'border-[#F79009]/40 bg-[#FFFAEB] text-[#B54708] dark:border-[#9A3412] dark:bg-[#431407] dark:text-[#FDBA74]',
    barClass: 'bg-[#F79009]',
  }
}

function defaultCheckedIds(checklist: JdOptimizationItem[]): string[] {
  const important = checklist
    .filter((item) => item.priority === 'high' || item.priority === 'medium')
    .map((item) => item.id)
  return important.length > 0 ? important : checklist.map((item) => item.id)
}

function formatAnalyzedTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function KeywordBucket({
  variant,
  title,
  keywords,
  emptyText,
}: {
  variant: 'matched' | 'missing'
  title: string
  keywords: string[]
  emptyText: string
}) {
  const [expanded, setExpanded] = useState(false)
  const hasOverflow = keywords.length > MAX_COLLAPSED_KEYWORDS
  const visible =
    hasOverflow && !expanded
      ? keywords.slice(0, MAX_COLLAPSED_KEYWORDS)
      : keywords

  const isMatched = variant === 'matched'

  return (
    <div className="flex flex-col rounded-xl border border-[#E7E9F3] bg-[#FAFBFF] p-3 dark:border-[#23283B] dark:bg-[#121521]">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span
          className={cn(
            'inline-flex items-center gap-1.5 text-[12px] font-bold whitespace-nowrap',
            isMatched
              ? 'text-[#027A48] dark:text-[#86EFAC]'
              : 'text-[#B54708] dark:text-[#FDBA74]',
          )}
        >
          {isMatched ? (
            <CheckCircle2 className="size-3.5 shrink-0" />
          ) : (
            <AlertTriangle className="size-3.5 shrink-0" />
          )}
          <span>{title}</span>
        </span>
        <span
          className={cn(
            'rounded-full px-2 py-0.5 font-mono text-[10.5px] font-semibold',
            isMatched
              ? 'bg-[#ECFDF3] text-[#027A48] dark:bg-[#052E16] dark:text-[#86EFAC]'
              : 'bg-[#FFFAEB] text-[#B54708] dark:bg-[#431407] dark:text-[#FDBA74]',
          )}
        >
          {keywords.length}
        </span>
      </div>

      {keywords.length > 0 ? (
        <>
          <div className="flex flex-wrap gap-1.5">
            {visible.map((kw) => (
              <span
                key={kw}
                className={cn(
                  'inline-flex items-center rounded-md border px-2 py-0.5 text-[11.5px] font-medium leading-snug',
                  isMatched
                    ? 'border-[#A6F4C5] bg-[#ECFDF3] text-[#027A48] dark:border-[#166534] dark:bg-[#052E16] dark:text-[#86EFAC]'
                    : 'border-[#FEDF89] bg-[#FFFAEB] text-[#B54708] dark:border-[#9A3412] dark:bg-[#431407]/70 dark:text-[#FDBA74]',
                )}
              >
                {kw}
              </span>
            ))}
          </div>
          {hasOverflow ? (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="mt-2 inline-flex items-center gap-0.5 self-start text-[11px] font-medium text-[#5A6ACF] hover:underline"
            >
              {expanded ? (
                <>
                  <span>收起部分标签</span>
                  <ChevronUp className="size-3" />
                </>
              ) : (
                <>
                  <span>展开其余 {keywords.length - MAX_COLLAPSED_KEYWORDS} 项</span>
                  <ChevronDown className="size-3" />
                </>
              )}
            </button>
          ) : null}
        </>
      ) : (
        <p
          className={cn(
            'text-[11.5px]',
            isMatched ? 'text-[#8C8FA8]' : 'text-[#027A48] dark:text-[#86EFAC]',
          )}
        >
          {emptyText}
        </p>
      )}
    </div>
  )
}

/**
 * 可交互的 JD 匹配度诊断卡片：
 * 展示匹配度分值、命中/缺失关键词、经历相关性建议与可勾选优化清单，
 * 并支持一键将勾选条目提交给简历 Agent 生成 Diff 变更提案。
 * 使用容器查询（@container）同时适配 660px 抽屉与较窄的对话流卡片。
 */
export function JdDiagnosisCard({
  diagnosis,
  compact = false,
  staleHint,
  rewriteDisabled = false,
  rewriteDisabledReason,
  onExecuteChecklist,
  onRediagnose,
  rediagnosing = false,
}: {
  diagnosis: ResumeJdDiagnosis
  compact?: boolean
  staleHint?: string | null
  rewriteDisabled?: boolean
  rewriteDisabledReason?: string
  onExecuteChecklist?: (
    items: JdOptimizationItem[],
    diagnosis: ResumeJdDiagnosis,
  ) => void
  onRediagnose?: () => void
  rediagnosing?: boolean
}) {
  // 按 diagnosis.id 重置勾选状态，避免诊断刷新后保留旧 ID
  const [stateDiagnosisId, setStateDiagnosisId] = useState(diagnosis.id)
  const [checkedIds, setCheckedIds] = useState<string[]>(() =>
    defaultCheckedIds(diagnosis.checklist),
  )

  if (stateDiagnosisId !== diagnosis.id) {
    setStateDiagnosisId(diagnosis.id)
    setCheckedIds(defaultCheckedIds(diagnosis.checklist))
  }

  const scoreMeta = getScoreMeta(diagnosis.score)
  const checkedSet = new Set(checkedIds)
  const selectedItems = diagnosis.checklist.filter((item) =>
    checkedSet.has(item.id),
  )
  const allChecked =
    diagnosis.checklist.length > 0 &&
    selectedItems.length === diagnosis.checklist.length
  const totalKeywords =
    diagnosis.matchedKeywords.length + diagnosis.missingKeywords.length

  function toggleItem(id: string) {
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  function toggleAll() {
    if (allChecked) {
      setCheckedIds([])
    } else {
      setCheckedIds(diagnosis.checklist.map((item) => item.id))
    }
  }

  return (
    <div
      className={cn(
        '@container rounded-2xl border border-[#E7E9F3] bg-white text-[#14152B] shadow-[0_1px_3px_rgba(20,21,43,.04)] dark:border-[#23283B] dark:bg-[#161926] dark:text-[#F1F5F9]',
        compact ? 'p-3.5' : 'p-4.5',
      )}
    >
      {/* 头部：左侧评分卡 + 右侧标题/摘要/进度条，不再被重诊按钮挤压成窄竖列 */}
      <div className="flex items-start gap-3.5">
        <div
          className={cn(
            'flex w-[88px] shrink-0 flex-col items-center justify-center rounded-2xl border px-2.5 py-2.5 text-center',
            scoreMeta.ringClass,
          )}
        >
          <div className="flex items-baseline gap-0.5 leading-none">
            <span className="text-[24px] font-extrabold tracking-tight tabular-nums">
              {diagnosis.score}
            </span>
            <span className="text-[11px] font-semibold opacity-80">分</span>
          </div>
          <span className="mt-1.5 text-[10.5px] font-semibold whitespace-nowrap">
            {scoreMeta.label}
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[13.5px] font-bold whitespace-nowrap text-[#14152B] dark:text-[#F1F5F9]">
                <Target className="size-3.5 shrink-0 text-[#5A6ACF]" />
                JD 匹配度诊断
              </span>
              {diagnosis.roleTitle ? (
                <span className="rounded-md bg-[#EEF0FF] px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-[#5A6ACF] dark:bg-[#1E2436] dark:text-[#A5B4FC]">
                  {diagnosis.roleTitle}
                </span>
              ) : null}
              {diagnosis.analyzedAt ? (
                <span className="text-[11px] whitespace-nowrap text-[#8C8FA8]">
                  {formatAnalyzedTime(diagnosis.analyzedAt)}
                </span>
              ) : null}
            </div>

            {onRediagnose ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={rediagnosing}
                onClick={onRediagnose}
                className="h-7 shrink-0 gap-1 rounded-lg bg-white px-2.5 text-[11.5px] dark:bg-[#121521]"
              >
                <RefreshCw
                  className={cn('size-3', rediagnosing && 'animate-spin')}
                />
                重新诊断
              </Button>
            ) : null}
          </div>

          <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#565A78] dark:text-[#CBD5E1]">
            {diagnosis.summary}
          </p>

          <div className="mt-2.5 flex items-center gap-2.5">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#F1F2F8] dark:bg-[#23283B]">
              <div
                className={cn(
                  'h-full rounded-full transition-all duration-300',
                  scoreMeta.barClass,
                )}
                style={{ width: `${Math.max(4, diagnosis.score)}%` }}
              />
            </div>
            {totalKeywords > 0 ? (
              <span className="shrink-0 font-mono text-[11px] text-[#8C8FA8]">
                关键词命中 {diagnosis.matchedKeywords.length}/{totalKeywords}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {staleHint ? (
        <div className="mt-3.5 flex items-center gap-1.5 rounded-xl border border-[#F79009]/30 bg-[#FFFAEB] px-3 py-2 text-[11.5px] text-[#B54708] dark:border-[#9A3412] dark:bg-[#431407]/50 dark:text-[#FDBA74]">
          <AlertTriangle className="size-3.5 shrink-0" />
          <span>{staleHint}</span>
        </div>
      ) : null}

      {/* 命中关键词 & 缺失技能（容器宽度 >= 440px 时双列，更窄时自动单列堆叠） */}
      <div className="mt-4 grid grid-cols-1 gap-3 @[440px]:grid-cols-2">
        <KeywordBucket
          variant="matched"
          title="命中关键词"
          keywords={diagnosis.matchedKeywords}
          emptyText="暂未识别到明确命中项"
        />
        <KeywordBucket
          variant="missing"
          title="缺失技能 / 关键词"
          keywords={diagnosis.missingKeywords}
          emptyText="核心要求关键词已基本覆盖"
        />
      </div>

      {/* 经历相关性建议 */}
      {diagnosis.experienceAdvice.length > 0 ? (
        <div className="mt-4">
          <div className="mb-2 flex items-center gap-1.5 text-[12.5px] font-bold text-[#14152B] dark:text-[#F1F5F9]">
            <Briefcase className="size-3.5 text-[#5A6ACF]" />
            经历相关性建议
          </div>
          <div className="space-y-2">
            {diagnosis.experienceAdvice.map((item, idx) => {
              const badge = RELEVANCE_STYLE[item.relevance]
              return (
                <div
                  key={`${item.experience}-${idx}`}
                  className="rounded-xl border border-[#E7E9F3] bg-[#FAFBFF] px-3.5 py-2.5 text-[12.5px] dark:border-[#23283B] dark:bg-[#121521]"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[#14152B] dark:text-[#F1F5F9]">
                      {item.experience}
                    </span>
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-[10.5px] font-semibold whitespace-nowrap',
                        badge.className,
                      )}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <p className="mt-1 text-[12px] leading-relaxed text-[#565A78] dark:text-[#CBD5E1]">
                    {item.suggestion}
                  </p>
                </div>
              )
            })}
          </div>
        </div>
      ) : null}

      {/* 可勾选优化清单 + 一键定向改写 */}
      {diagnosis.checklist.length > 0 ? (
        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[#14152B] dark:text-[#F1F5F9]">
              <ListChecks className="size-3.5 text-[#5A6ACF]" />
              可勾选优化清单（{selectedItems.length}/{diagnosis.checklist.length}）
            </span>
            <button
              type="button"
              onClick={toggleAll}
              className="text-[11.5px] font-medium whitespace-nowrap text-[#5A6ACF] hover:underline"
            >
              {allChecked ? '取消全选' : '全选'}
            </button>
          </div>

          <div className="space-y-2">
            {diagnosis.checklist.map((item) => {
              const checked = checkedSet.has(item.id)
              const priority = PRIORITY_STYLE[item.priority]
              return (
                <label
                  key={item.id}
                  className={cn(
                    'flex cursor-pointer items-start gap-2.5 rounded-xl border px-3.5 py-2.5 transition-colors select-none',
                    checked
                      ? 'border-[#5A6ACF]/45 bg-[#EEF0FF]/45 dark:border-[#6366F1]/50 dark:bg-[#1E2436]/80'
                      : 'border-[#E7E9F3] bg-white hover:bg-[#FAFBFF] dark:border-[#23283B] dark:bg-[#121521] dark:hover:bg-[#1A1F31]',
                  )}
                >
                  <span
                    className={cn(
                      'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border transition-colors',
                      checked
                        ? 'border-[#5A6ACF] bg-[#5A6ACF] text-white'
                        : 'border-[#CBD5E1] bg-white dark:border-[#334155] dark:bg-[#0F111A]',
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleItem(item.id)}
                      className="sr-only"
                    />
                    {checked ? <Check className="size-3 stroke-[2.5]" /> : null}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[12.5px] font-semibold text-[#14152B] dark:text-[#F1F5F9]">
                        {item.title}
                      </span>
                      <span
                        className={cn(
                          'rounded border px-1.5 py-0 text-[10px] font-semibold whitespace-nowrap',
                          priority.className,
                        )}
                      >
                        {priority.label}
                      </span>
                      {item.section ? (
                        <span className="rounded bg-[#F1F2F8] px-1.5 py-0 text-[10px] font-medium whitespace-nowrap text-[#565A78] dark:bg-[#23283B] dark:text-[#CBD5E1]">
                          {item.section}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-[12px] leading-relaxed text-[#565A78] dark:text-[#94A3B8]">
                      {item.detail}
                    </p>
                  </div>
                </label>
              )
            })}
          </div>

          {onExecuteChecklist ? (
            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F2F8] pt-3 dark:border-[#23283B]">
              <span className="text-[11.5px] text-[#8C8FA8]">
                {rewriteDisabledReason
                  ? rewriteDisabledReason
                  : '执行后将在右侧生成待审 Diff 变更提案，确认后才会写入正文'}
              </span>
              <Button
                type="button"
                size="sm"
                disabled={rewriteDisabled || selectedItems.length === 0}
                onClick={() => onExecuteChecklist(selectedItems, diagnosis)}
                className="h-8.5 shrink-0 gap-1.5 rounded-xl bg-[#5A6ACF] px-4 text-[12.5px] font-semibold text-white hover:bg-[#4f5dbb] disabled:opacity-50"
              >
                <Sparkles className="size-3.5" />
                按已选 {selectedItems.length} 项一键定向改写
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
