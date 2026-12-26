'use client'

import { Copy, FileText, Trash2 } from 'lucide-react'
import Link from 'next/link'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import type { ResumeListItem } from '@/lib/types'
import { cn } from '@/lib/utils'

const SKELETON_WIDTHS = ['76%', '58%', '84%', '64%', '70%']

export function SidebarResumeList({
  resumes,
  isLoading,
  collapsed,
  pathname,
  onNavigate,
  onDuplicate,
  onDelete,
}: {
  resumes: ResumeListItem[]
  isLoading: boolean
  collapsed: boolean
  pathname: string
  onNavigate?: () => void
  onDuplicate: (item: ResumeListItem) => void
  onDelete: (item: ResumeListItem) => void
}) {
  return (
    <div
      className={cn(
        'flex-1 overflow-y-auto',
        collapsed ? 'px-2 py-2' : 'px-2.5 pb-3',
      )}
    >
      {isLoading ? (
        <div
          className="flex flex-col gap-1.5 py-1"
          aria-label="正在加载简历列表"
        >
          {SKELETON_WIDTHS.map((width, index) =>
            collapsed ? (
              <Skeleton key={index} className="mx-auto size-9 rounded-lg" />
            ) : (
              <div
                key={index}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2.5"
              >
                <Skeleton className="size-4 shrink-0 rounded" />
                <Skeleton className="h-3.5 rounded" style={{ width }} />
              </div>
            ),
          )}
        </div>
      ) : resumes.length === 0 ? (
        collapsed ? null : (
          <div className="mx-1.5 mt-2 rounded-xl border border-dashed border-[#E7E9F3] bg-[#FAFBFF] px-3 py-6 text-center">
            <p className="text-[12px] font-medium text-[#565A78]">暂无简历</p>
            <p className="mt-1 text-[11px] leading-relaxed text-[#8C8FA8]">
              点击上方「新建」或「导入」开启你的第一份简历对话
            </p>
          </div>
        )
      ) : (
        <ul className="flex flex-col gap-0.5">
          {resumes.map((item) => {
            const href = `/resumes/${item.id}`
            const active = pathname === href

            if (collapsed) {
              return (
                <li key={item.id}>
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Link
                          href={href}
                          onClick={onNavigate}
                          className={cn(
                            'mx-auto flex size-10 items-center justify-center rounded-lg transition-colors',
                            active
                              ? 'bg-[#EEF0FF] font-semibold text-[#5A6ACF]'
                              : 'text-[#565A78] hover:bg-[#F6F7FB] hover:text-[#14152B]',
                          )}
                        />
                      }
                    >
                      <FileText className="size-[18px] shrink-0" />
                      <span className="sr-only">{item.title}</span>
                    </TooltipTrigger>
                    <TooltipContent side="right" sideOffset={8}>
                      {item.title}
                    </TooltipContent>
                  </Tooltip>
                </li>
              )
            }

            return (
              <li
                key={item.id}
                className={cn(
                  'group relative flex items-center rounded-lg transition-colors',
                  active
                    ? 'bg-[#EEF0FF] text-[#5A6ACF]'
                    : 'text-[#565A78] hover:bg-[#F6F7FB] hover:text-[#14152B]',
                )}
              >
                <Link
                  href={href}
                  onClick={onNavigate}
                  className="flex min-w-0 flex-1 items-center gap-2 py-2 pr-14 pl-3 text-[13px]"
                >
                  <FileText
                    className={cn(
                      'size-4 shrink-0 transition-colors',
                      active
                        ? 'text-[#5A6ACF]'
                        : 'text-[#8C8FA8] group-hover:text-[#565A78]',
                    )}
                  />
                  <span
                    className={cn(
                      'truncate leading-snug',
                      active ? 'font-semibold' : 'font-normal',
                    )}
                  >
                    {item.title}
                  </span>
                  {item.hasTargetJd ? (
                    <span
                      title="已绑定目标岗位 JD"
                      className="shrink-0 rounded bg-[#EEF0FF] px-1 py-0 text-[9.5px] font-bold text-[#5A6ACF]"
                    >
                      JD
                    </span>
                  ) : null}
                </Link>
                <div className="absolute right-1.5 flex items-center gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:focus-within:opacity-100 sm:group-hover:opacity-100">
                  <button
                    type="button"
                    aria-label={`复制 ${item.title}`}
                    title="复制简历，派生新岗位版本"
                    onClick={(event) => {
                      event.preventDefault()
                      event.stopPropagation()
                      onDuplicate(item)
                    }}
                    className="flex size-6 items-center justify-center rounded-md text-[#8C8FA8] transition-colors hover:bg-white/90 hover:text-[#5A6ACF]"
                  >
                    <Copy className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`删除 ${item.title}`}
                    title="删除简历"
                    onClick={(event) => {
                      event.preventDefault()
                      event.stopPropagation()
                      onDelete(item)
                    }}
                    className="flex size-6 items-center justify-center rounded-md text-[#8C8FA8] transition-colors hover:bg-white/90 hover:text-[#B42318]"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
