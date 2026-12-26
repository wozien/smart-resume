'use client'

import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'
import { useState } from 'react'
import { cn } from '@/lib/utils'

const MAX_COLLAPSED_KEYWORDS = 12

export function KeywordBucket({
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
                  'inline-flex items-center rounded-md border px-2 py-0.5 text-[11.5px] leading-snug font-medium',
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
                  <span>
                    展开其余 {keywords.length - MAX_COLLAPSED_KEYWORDS} 项
                  </span>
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
