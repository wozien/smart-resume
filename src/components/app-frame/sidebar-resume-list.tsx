'use client'

import { Check, Copy, FileText, Pencil, Search, Trash2, X } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import type { ResumeListItem } from '@/lib/types'
import { cn } from '@/lib/utils'

const SKELETON_WIDTHS = ['76%', '58%', '84%', '64%', '70%']

function formatRelativeTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const diffMs = Date.now() - date.getTime()
  const diffMin = Math.floor(diffMs / 60_000)
  if (diffMin < 1) return '刚刚'
  if (diffMin < 60) return `${diffMin}分钟前`
  const diffHour = Math.floor(diffMin / 60)
  if (diffHour < 24) return `${diffHour}小时前`
  const diffDay = Math.floor(diffHour / 24)
  if (diffDay === 1) return '昨天'
  if (diffDay < 7) return `${diffDay}天前`
  return date.toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' })
}

export function SidebarResumeList({
  resumes,
  isLoading,
  collapsed,
  pathname,
  onNavigate,
  onRename,
  onDuplicate,
  onDelete,
}: {
  resumes: ResumeListItem[]
  isLoading: boolean
  collapsed: boolean
  pathname: string
  onNavigate?: () => void
  onRename: (id: string, nextTitle: string) => void
  onDuplicate: (item: ResumeListItem) => void
  onDelete: (item: ResumeListItem) => void
}) {
  const [search, setSearch] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingTitle, setEditingTitle] = useState('')

  const query = search.trim().toLowerCase()
  const filteredResumes = query
    ? resumes.filter(
        (item) =>
          item.title.toLowerCase().includes(query) ||
          item.preview.toLowerCase().includes(query),
      )
    : resumes

  function startRename(item: ResumeListItem) {
    setEditingId(item.id)
    setEditingTitle(item.title)
  }

  function cancelRename() {
    setEditingId(null)
    setEditingTitle('')
  }

  function commitRename(item: ResumeListItem) {
    const next = editingTitle.trim()
    setEditingId(null)
    setEditingTitle('')
    if (!next || next === item.title) return
    onRename(item.id, next)
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* 展开态且有简历时展示轻量搜索框 */}
      {!collapsed && !isLoading && resumes.length > 0 ? (
        <div className="shrink-0 px-3 pb-2">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-2.5 size-3.5 text-[#8C8FA8]" />
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="搜索标题或岗位关键词…"
              aria-label="搜索简历"
              className="h-8 w-full rounded-lg border border-[#E7E9F3] bg-[#FAFBFF] pr-7 pl-8 text-[12px] text-[#14152B] outline-none placeholder:text-[#8C8FA8] focus:border-[#5A6ACF]/50 focus:bg-white dark:border-[#23283B] dark:bg-[#121521] dark:text-[#F1F5F9]"
            />
            {search ? (
              <button
                type="button"
                aria-label="清空搜索"
                onClick={() => setSearch('')}
                className="absolute right-1.5 flex size-5 items-center justify-center rounded text-[#8C8FA8] hover:text-[#14152B]"
              >
                <X className="size-3" />
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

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
        ) : filteredResumes.length === 0 ? (
          collapsed ? null : (
            <div className="mx-1.5 mt-2 rounded-xl border border-dashed border-[#E7E9F3] bg-[#FAFBFF] px-3 py-5 text-center">
              <p className="text-[12px] font-medium text-[#565A78]">
                未找到匹配简历
              </p>
              <button
                type="button"
                onClick={() => setSearch('')}
                className="mt-1.5 text-[11px] font-medium text-[#5A6ACF] hover:underline"
              >
                清除搜索关键词
              </button>
            </div>
          )
        ) : (
          <ul className="flex flex-col gap-0.5">
            {filteredResumes.map((item) => {
              const href = `/resumes/${item.id}`
              const active = pathname === href
              const isEditing = editingId === item.id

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
                        {!item.hasBody ? '（空稿）' : ''}
                      </TooltipContent>
                    </Tooltip>
                  </li>
                )
              }

              if (isEditing) {
                return (
                  <li
                    key={item.id}
                    className="flex items-center gap-1 rounded-lg border border-[#5A6ACF]/45 bg-white px-2 py-1.5 dark:bg-[#161926]"
                  >
                    <input
                      type="text"
                      value={editingTitle}
                      autoFocus
                      maxLength={60}
                      onChange={(event) => setEditingTitle(event.target.value)}
                      onKeyDown={(event) => {
                        if (
                          event.key === 'Enter' &&
                          !event.nativeEvent.isComposing
                        ) {
                          event.preventDefault()
                          commitRename(item)
                        } else if (event.key === 'Escape') {
                          event.preventDefault()
                          cancelRename()
                        }
                      }}
                      onBlur={() => commitRename(item)}
                      aria-label="重命名简历"
                      className="min-w-0 flex-1 bg-transparent text-[12.5px] font-medium text-[#14152B] outline-none dark:text-[#F1F5F9]"
                    />
                    <button
                      type="button"
                      aria-label="确认重命名"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => commitRename(item)}
                      className="flex size-5 shrink-0 items-center justify-center rounded text-[#027A48] hover:bg-[#ECFDF3]"
                    >
                      <Check className="size-3.5" />
                    </button>
                  </li>
                )
              }

              const timeLabel = formatRelativeTime(item.updatedAt)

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
                    className="flex min-w-0 flex-1 items-start gap-2 py-2 pr-2 pl-2.5 text-[13px] group-hover:pr-[74px]"
                  >
                    <FileText
                      className={cn(
                        'mt-0.5 size-4 shrink-0 transition-colors',
                        active
                          ? 'text-[#5A6ACF]'
                          : 'text-[#8C8FA8] group-hover:text-[#565A78]',
                      )}
                    />
                    <div className="min-w-0 flex-1">
                      <span
                        className={cn(
                          'block truncate leading-snug',
                          active ? 'font-semibold' : 'font-normal',
                        )}
                      >
                        {item.title}
                      </span>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-[#8C8FA8]">
                        {timeLabel ? <span>{timeLabel}</span> : null}
                        {!item.hasBody ? (
                          <span className="rounded bg-[#F1F2F8] px-1 py-0 text-[9.5px] font-medium text-[#565A78] dark:bg-[#1E2436] dark:text-[#94A3B8]">
                            空稿
                          </span>
                        ) : null}
                        {item.hasTargetJd ? (
                          <span
                            title="已绑定目标岗位 JD"
                            className="rounded bg-[#EEF0FF] px-1 py-0 text-[9.5px] font-bold text-[#5A6ACF] dark:bg-[#1E2436] dark:text-[#A5B4FC]"
                          >
                            JD
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </Link>

                  <div className="absolute right-1.5 flex items-center gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:focus-within:opacity-100 sm:group-hover:opacity-100">
                    <button
                      type="button"
                      aria-label={`重命名 ${item.title}`}
                      title="重命名"
                      onClick={(event) => {
                        event.preventDefault()
                        event.stopPropagation()
                        startRename(item)
                      }}
                      className="flex size-6 items-center justify-center rounded-md text-[#8C8FA8] transition-colors hover:bg-white/90 hover:text-[#5A6ACF]"
                    >
                      <Pencil className="size-3" />
                    </button>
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
                      <Copy className="size-3" />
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
                      <Trash2 className="size-3" />
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
