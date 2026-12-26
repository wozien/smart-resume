'use client'

import { Check, ListChecks, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type {
  JdOptimizationItem,
  JdOptimizationPriority,
  ResumeJdDiagnosis,
} from '@/lib/types'
import { cn } from '@/lib/utils'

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

export function DiagnosisChecklist({
  diagnosis,
  checkedSet,
  selectedItems,
  allChecked,
  onToggleItem,
  onToggleAll,
  rewriteDisabled,
  rewriteDisabledReason,
  onExecuteChecklist,
}: {
  diagnosis: ResumeJdDiagnosis
  checkedSet: ReadonlySet<string>
  selectedItems: JdOptimizationItem[]
  allChecked: boolean
  onToggleItem: (id: string) => void
  onToggleAll: () => void
  rewriteDisabled: boolean
  rewriteDisabledReason?: string
  onExecuteChecklist?: (
    items: JdOptimizationItem[],
    diagnosis: ResumeJdDiagnosis,
  ) => void
}) {
  if (diagnosis.checklist.length === 0) return null

  return (
    <div className="mt-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[#14152B] dark:text-[#F1F5F9]">
          <ListChecks className="size-3.5 text-[#5A6ACF]" />
          可勾选优化清单（{selectedItems.length}/{diagnosis.checklist.length}）
        </span>
        <button
          type="button"
          onClick={onToggleAll}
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
                  onChange={() => onToggleItem(item.id)}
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
  )
}
