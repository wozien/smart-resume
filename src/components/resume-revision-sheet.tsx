'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  BookmarkPlus,
  CheckCircle2,
  Clock,
  Code2,
  Eye,
  GitCompareArrows,
  History,
  Loader2,
  RotateCcw,
  Sparkles,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { ResumeDiffBlocks } from '@/components/resume-diff-view'
import { ResumePreview } from '@/components/resume-preview'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/lib/api'
import type { TemplateId } from '@/lib/constants'
import { computeResumeDiff } from '@/lib/resume-diff'
import type { ResumeRevision, ResumeRevisionSource } from '@/lib/types'
import { cn } from '@/lib/utils'

const SOURCE_META: Record<
  ResumeRevisionSource,
  { label: string; badgeClass: string }
> = {
  ai: {
    label: 'AI 润色',
    badgeClass:
      'bg-[#EEF0FF] text-[#5A6ACF] dark:bg-[#6366F1]/20 dark:text-[#A5B4FC]',
  },
  manual: {
    label: '手动快照',
    badgeClass:
      'bg-[#F1F5F9] text-[#475569] dark:bg-[#1E2436] dark:text-[#CBD5E1]',
  },
  restore: {
    label: '版本恢复',
    badgeClass:
      'bg-[#FEF3C7] text-[#B45309] dark:bg-[#431407] dark:text-[#FDBA74]',
  },
  initial: {
    label: '初始版本',
    badgeClass:
      'bg-[#ECFDF3] text-[#027A48] dark:bg-[#052E16] dark:text-[#86EFAC]',
  },
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const now = new Date()
  const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000)
  if (diffSec < 60) return '刚刚'
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分钟前`
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} 小时前`
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function ResumeRevisionSheet({
  resumeId,
  open,
  onOpenChange,
  currentBody,
  templateId,
  onRestored,
  onRevisionCountChange,
}: {
  resumeId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  currentBody: string
  templateId: TemplateId
  onRestored: (data: {
    body: string
    previousBody: string | null
    revisionCount: number
  }) => void
  onRevisionCountChange: (count: number) => void
}) {
  const queryClient = useQueryClient()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [inspectTab, setInspectTab] = useState<'diff' | 'preview' | 'source'>(
    'diff',
  )
  const [snapshotNote, setSnapshotNote] = useState('')
  const [showNoteInput, setShowNoteInput] = useState(false)

  const revisionsQuery = useQuery({
    queryKey: ['resume-revisions', resumeId],
    queryFn: () =>
      api<{ revisions: ResumeRevision[] }>(
        `/api/resumes/${resumeId}/revisions`,
      ),
    enabled: open,
  })

  const revisions = useMemo(
    () => revisionsQuery.data?.revisions ?? [],
    [revisionsQuery.data],
  )

  const activeRevision = useMemo(() => {
    if (revisions.length === 0) return null
    if (selectedId) {
      const found = revisions.find((item) => item.id === selectedId)
      if (found) return found
    }
    return revisions[0]
  }, [revisions, selectedId])

  const diffWithCurrent = useMemo(() => {
    if (!activeRevision) return null
    // Show what restoring this revision would change relative to currentBody
    return computeResumeDiff(currentBody, activeRevision.body)
  }, [activeRevision, currentBody])

  const createSnapshot = useMutation({
    mutationFn: (summary?: string) =>
      api<{ revision: ResumeRevision; revisionCount: number }>(
        `/api/resumes/${resumeId}/revisions`,
        {
          method: 'POST',
          body: JSON.stringify({
            summary: summary?.trim() || undefined,
            body: currentBody,
          }),
        },
      ),
    onSuccess: (data) => {
      setSnapshotNote('')
      setShowNoteInput(false)
      setSelectedId(data.revision.id)
      onRevisionCountChange(data.revisionCount)
      void queryClient.invalidateQueries({
        queryKey: ['resume-revisions', resumeId],
      })
      void queryClient.invalidateQueries({ queryKey: ['resume', resumeId] })
      toast.success('已保存当前正文快照')
    },
    onError: (err) => toast.error(err.message),
  })

  const restoreRevision = useMutation({
    mutationFn: (revisionId: string) =>
      api<{
        body: string
        previousBody: string | null
        revisionCount: number
      }>(`/api/resumes/${resumeId}/revisions/${revisionId}/restore`, {
        method: 'POST',
      }),
    onSuccess: (data) => {
      onRestored(data)
      void queryClient.invalidateQueries({
        queryKey: ['resume-revisions', resumeId],
      })
      void queryClient.invalidateQueries({ queryKey: ['resume', resumeId] })
      void queryClient.invalidateQueries({ queryKey: ['resumes'] })
      toast.success('已恢复到所选修订版本')
      onOpenChange(false)
    },
    onError: (err) => toast.error(err.message),
  })

  const isSameAsCurrent = activeRevision?.body === currentBody

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full gap-0 p-0 data-[side=right]:sm:max-w-4xl"
      >
        {/* 顶栏 */}
        <SheetHeader className="shrink-0 border-b border-[#E7E9F3] bg-white px-5 py-4 pr-12 dark:border-[#23283B] dark:bg-[#161926]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <SheetTitle className="flex items-center gap-2 text-[16px] font-bold text-[#14152B] dark:text-[#F1F5F9]">
                <History className="size-4 text-[#5A6ACF]" />
                修订历史
                <span className="rounded-full bg-[#F6F7FB] px-2 py-0.5 text-[11px] font-semibold text-[#565A78] dark:bg-[#1E2436] dark:text-[#94A3B8]">
                  共 {revisions.length} 个版本
                </span>
              </SheetTitle>
              <SheetDescription className="mt-0.5 text-[12px] text-[#8C8FA8]">
                每次采纳 AI 修改或恢复版本都会自动归档，可随时对比差异并一键回溯。
              </SheetDescription>
            </div>

            {currentBody.trim().length > 0 ? (
              showNoteInput ? (
                <form
                  className="flex items-center gap-1.5"
                  onSubmit={(event) => {
                    event.preventDefault()
                    createSnapshot.mutate(snapshotNote)
                  }}
                >
                  <Input
                    value={snapshotNote}
                    onChange={(event) => setSnapshotNote(event.target.value)}
                    placeholder="备注（如：投递字节前终稿）"
                    className="h-8 w-44 text-[12px]"
                    maxLength={80}
                    autoFocus
                  />
                  <Button
                    type="submit"
                    size="sm"
                    disabled={createSnapshot.isPending}
                    className="h-8 rounded-lg bg-[#5A6ACF] px-3 text-[12px] hover:bg-[#4f5dbb]"
                  >
                    {createSnapshot.isPending ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      '保存'
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowNoteInput(false)}
                    className="h-8 px-2 text-[12px]"
                  >
                    取消
                  </Button>
                </form>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowNoteInput(true)}
                  className="h-8 gap-1.5 rounded-lg border-[#E7E9F3] bg-white px-3 text-[12px] font-medium"
                >
                  <BookmarkPlus className="size-3.5 text-[#5A6ACF]" />
                  保存当前快照
                </Button>
              )
            ) : null}
          </div>
        </SheetHeader>

        {/* 主体双栏：左时间线 + 右检视器 */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#F6F7FB] sm:flex-row dark:bg-[#0F111A]">
          {/* 左：修订时间线 */}
          <aside className="pane-scroll max-h-56 shrink-0 overflow-y-auto border-b border-[#E7E9F3] bg-white p-3 sm:max-h-none sm:w-64 sm:border-r sm:border-b-0 dark:border-[#23283B] dark:bg-[#161926]">
            {revisionsQuery.isLoading ? (
              <div className="space-y-2.5 p-1">
                {[0, 1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="space-y-2 rounded-xl border border-[#E7E9F3] p-3"
                  >
                    <Skeleton className="h-4 w-16" />
                    <Skeleton className="h-3.5 w-full" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                ))}
              </div>
            ) : revisions.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#E7E9F3] px-4 py-10 text-center">
                <Sparkles className="mb-2 size-5 text-[#8C8FA8]" />
                <p className="text-[13px] font-semibold text-[#14152B]">
                  暂无修订记录
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-[#8C8FA8]">
                  采纳 AI 修改提案或点击上方「保存当前快照」后，历史版本会记录在这里。
                </p>
              </div>
            ) : (
              <ul className="space-y-1.5">
                {revisions.map((item, idx) => {
                  const selected = activeRevision?.id === item.id
                  const meta = SOURCE_META[item.source] ?? SOURCE_META.ai
                  const matchesCurrent = item.body === currentBody
                  const versionNumber = revisions.length - idx

                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(item.id)}
                        className={cn(
                          'w-full rounded-xl border p-3 text-left transition-all',
                          selected
                            ? 'border-[#5A6ACF] bg-[#EEF0FF]/55 ring-1 ring-[#5A6ACF]/30 dark:border-[#6366F1] dark:bg-[#1E2436]'
                            : 'border-transparent bg-transparent hover:border-[#E7E9F3] hover:bg-[#FAFBFF] dark:hover:border-[#23283B] dark:hover:bg-[#121521]',
                        )}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span
                            className={cn(
                              'rounded-md px-1.5 py-0.5 text-[10px] font-semibold',
                              meta.badgeClass,
                            )}
                          >
                            #{versionNumber} · {meta.label}
                          </span>
                          {matchesCurrent ? (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#027A48] dark:text-[#86EFAC]">
                              <CheckCircle2 className="size-3" />
                              当前
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1.5 line-clamp-2 text-[12.5px] font-semibold text-[#14152B] dark:text-[#F1F5F9]">
                          {item.summary}
                        </p>
                        <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#8C8FA8]">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="size-3" />
                            {formatTimestamp(item.createdAt)}
                          </span>
                          <span>{item.charCount} 字</span>
                        </div>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </aside>

          {/* 右：所选版本详情、对比与恢复 */}
          <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
            {activeRevision ? (
              <>
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#E7E9F3] bg-white px-4 py-2.5 dark:border-[#23283B] dark:bg-[#161926]">
                  <div className="flex items-center gap-1 rounded-lg border border-[#E7E9F3] bg-[#F6F7FB] p-0.5 dark:border-[#23283B] dark:bg-[#0F111A]">
                    <button
                      type="button"
                      onClick={() => setInspectTab('diff')}
                      className={cn(
                        'inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[11.5px] font-semibold transition-colors',
                        inspectTab === 'diff'
                          ? 'bg-white text-[#5A6ACF] shadow-2xs dark:bg-[#161926] dark:text-[#A5B4FC]'
                          : 'text-[#565A78] hover:text-[#14152B]',
                      )}
                    >
                      <GitCompareArrows className="size-3.5" />
                      与当前对比
                    </button>
                    <button
                      type="button"
                      onClick={() => setInspectTab('preview')}
                      className={cn(
                        'inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[11.5px] font-semibold transition-colors',
                        inspectTab === 'preview'
                          ? 'bg-white text-[#5A6ACF] shadow-2xs dark:bg-[#161926] dark:text-[#A5B4FC]'
                          : 'text-[#565A78] hover:text-[#14152B]',
                      )}
                    >
                      <Eye className="size-3.5" />
                      预览此版
                    </button>
                    <button
                      type="button"
                      onClick={() => setInspectTab('source')}
                      className={cn(
                        'inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[11.5px] font-semibold transition-colors',
                        inspectTab === 'source'
                          ? 'bg-white text-[#5A6ACF] shadow-2xs dark:bg-[#161926] dark:text-[#A5B4FC]'
                          : 'text-[#565A78] hover:text-[#14152B]',
                      )}
                    >
                      <Code2 className="size-3.5" />
                      Markdown
                    </button>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    disabled={isSameAsCurrent || restoreRevision.isPending}
                    onClick={() => restoreRevision.mutate(activeRevision.id)}
                    className="h-8 gap-1.5 rounded-lg bg-[#5A6ACF] px-3 text-[12px] font-semibold text-white hover:bg-[#4f5dbb] disabled:opacity-50"
                  >
                    {restoreRevision.isPending ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <RotateCcw className="size-3.5" />
                    )}
                    {isSameAsCurrent ? '与当前正文一致' : '恢复到此版本'}
                  </Button>
                </div>

                <div className="pane-scroll flex-1 overflow-y-auto p-4 sm:p-5">
                  {inspectTab === 'diff' && diffWithCurrent ? (
                    <div className="space-y-3">
                      <p className="text-[11.5px] text-[#8C8FA8]">
                        对比方向：当前正文（红色 -）→ 恢复到所选版本后的结果（绿色 +）
                      </p>
                      <ResumeDiffBlocks diff={diffWithCurrent} />
                    </div>
                  ) : inspectTab === 'preview' ? (
                    <ResumePreview
                      body={activeRevision.body}
                      templateId={templateId}
                    />
                  ) : (
                    <pre className="overflow-x-auto rounded-2xl border border-[#E7E9F3] bg-white p-4 font-mono text-[12.5px] leading-relaxed whitespace-pre-wrap text-[#14152B] dark:border-[#23283B] dark:bg-[#161926] dark:text-[#E2E8F0]">
                      {activeRevision.body}
                    </pre>
                  )}
                </div>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center p-6 text-center text-[13px] text-[#8C8FA8]">
                选择左侧任意修订版本以查看对比与预览
              </div>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
