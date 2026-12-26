'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BookUser, Loader2, Plus, Upload } from 'lucide-react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'sonner'
import { BrandMark } from '@/components/brand-logo'
import { ImportResumeDialog } from '@/components/import-resume-dialog'
import { Button } from '@/components/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { api } from '@/lib/api'
import { UNNAMED_TITLE } from '@/lib/constants'
import { deriveDuplicateTitle } from '@/lib/resume-jd'
import { EMPTY_OVERVIEW, summarizeOverview } from '@/lib/resume-overview'
import type { ResumeListItem, ResumeOverview } from '@/lib/types'
import { cn } from '@/lib/utils'
import { DeleteResumeDialog, DuplicateResumeDialog } from './sidebar-dialogs'
import { SidebarResumeList } from './sidebar-resume-list'
import { SidebarUserMenu } from './sidebar-user-menu'

export function SidebarNav({
  collapsed = false,
  onNavigate,
}: {
  collapsed?: boolean
  onNavigate?: () => void
}) {
  const pathname = usePathname()
  const router = useRouter()
  const queryClient = useQueryClient()
  const [pendingDelete, setPendingDelete] = useState<ResumeListItem | null>(
    null,
  )
  const [pendingDuplicate, setPendingDuplicate] =
    useState<ResumeListItem | null>(null)
  const [duplicateTitle, setDuplicateTitle] = useState('')
  const [duplicateTargetJd, setDuplicateTargetJd] = useState('')
  const [includeSourceJd, setIncludeSourceJd] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [creatingMode, setCreatingMode] = useState<'new' | 'overview' | null>(
    null,
  )

  const list = useQuery({
    queryKey: ['resumes'],
    queryFn: () => api<{ resumes: ResumeListItem[] }>('/api/resumes'),
  })

  const overviewQuery = useQuery({
    queryKey: ['resume-overview'],
    queryFn: () => api<ResumeOverview>('/api/me/resume-overview'),
  })
  const overviewSummary = summarizeOverview(
    overviewQuery.data ?? EMPTY_OVERVIEW,
  )

  const create = useMutation({
    mutationFn: (payload: {
      title?: string
      body?: string
      filename?: string
      fromOverview?: boolean
    }) =>
      api<{ id: string }>('/api/resumes', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (data, variables) => {
      if (variables.fromOverview) {
        toast.success('已从「简历概况」复制生成新简历')
      }
      void queryClient.invalidateQueries({ queryKey: ['resumes'] })
      onNavigate?.()
      router.push(`/resumes/${data.id}`)
    },
    onError: (err) => toast.error(err.message),
    onSettled: () => setCreatingMode(null),
  })

  const remove = useMutation({
    mutationFn: (id: string) => api(`/api/resumes/${id}`, { method: 'DELETE' }),
    onSuccess: (_data, deletedId) => {
      setPendingDelete(null)
      void queryClient.invalidateQueries({ queryKey: ['resumes'] })
      toast.success('已删除简历')
      if (pathname === `/resumes/${deletedId}`) {
        router.replace('/')
      }
    },
    onError: (err) => toast.error(err.message),
  })

  const rename = useMutation({
    mutationFn: (payload: { id: string; title: string }) =>
      api(`/api/resumes/${payload.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ title: payload.title }),
      }),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ['resumes'] })
      void queryClient.invalidateQueries({ queryKey: ['resume', variables.id] })
      toast.success('已更新简历标题')
    },
    onError: (err) => toast.error(err.message),
  })

  const duplicate = useMutation({
    mutationFn: (payload: {
      sourceId: string
      title?: string
      targetJd?: string
      includeTargetJd?: boolean
    }) =>
      api<{ id: string; title: string; hasTargetJd: boolean }>(
        `/api/resumes/${payload.sourceId}/duplicate`,
        {
          method: 'POST',
          body: JSON.stringify({
            title: payload.title,
            targetJd: payload.targetJd,
            includeTargetJd: payload.includeTargetJd,
          }),
        },
      ),
    onSuccess: (data) => {
      setPendingDuplicate(null)
      setDuplicateTitle('')
      setDuplicateTargetJd('')
      setIncludeSourceJd(false)
      void queryClient.invalidateQueries({ queryKey: ['resumes'] })
      toast.success(
        data.hasTargetJd
          ? `已派生「${data.title}」并绑定目标 JD`
          : `已复制生成「${data.title}」`,
      )
      onNavigate?.()
      router.push(`/resumes/${data.id}`)
    },
    onError: (err) => toast.error(err.message),
  })

  const resumes = list.data?.resumes ?? []

  function openDuplicateDialog(item: ResumeListItem) {
    setDuplicateTitle(
      deriveDuplicateTitle(
        item.title,
        resumes.map((row) => row.title),
      ),
    )
    setDuplicateTargetJd('')
    setIncludeSourceJd(false)
    setPendingDuplicate(item)
  }

  function handleConfirmDuplicate() {
    if (!pendingDuplicate || duplicate.isPending) return
    const cleanJd = duplicateTargetJd.trim()
    duplicate.mutate({
      sourceId: pendingDuplicate.id,
      title: duplicateTitle.trim() || undefined,
      targetJd: cleanJd ? cleanJd : undefined,
      includeTargetJd: !cleanJd && includeSourceJd,
    })
  }

  function handleCreateNew() {
    if (create.isPending) return
    setCreatingMode('new')
    create.mutate({ title: UNNAMED_TITLE, body: '' })
  }

  function handleCreateFromOverview() {
    if (create.isPending) return
    if (!overviewQuery.isLoading && !overviewSummary.hasContent) {
      toast.info('个人中心「简历概况」暂无内容，请先填写并保存')
      onNavigate?.()
      router.push('/account?tab=overview')
      return
    }
    setCreatingMode('overview')
    create.mutate({ fromOverview: true })
  }

  return (
    <div className="flex h-full flex-col bg-white select-none">
      {/* 顶部产品 Logo 区域 */}
      <Link
        href="/"
        onClick={onNavigate}
        className={cn(
          'flex h-16 shrink-0 items-center',
          collapsed ? 'justify-center px-2' : 'gap-2.5 px-4',
        )}
      >
        <BrandMark
          size="sm"
          className="shadow-[0_4px_12px_rgba(90,106,207,.24)]"
        />
        {collapsed ? (
          <span className="sr-only">智简助手</span>
        ) : (
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-[15px] font-extrabold tracking-tight text-[#14152B]">
              智简助手
            </span>
            <span className="rounded-md bg-[#EEF0FF] px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-[#5A6ACF] uppercase">
              AI
            </span>
          </div>
        )}
      </Link>

      <ImportResumeDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        onImported={onNavigate}
      />

      {/* 新建 / 从概况创建 / 导入 快捷操作栏 */}
      {collapsed ? (
        <div className="flex flex-col items-center gap-1 border-b border-[#F1F2F8] px-2 py-3">
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-9 rounded-lg text-[#5A6ACF] hover:bg-[#EEF0FF]"
                  onClick={handleCreateNew}
                  disabled={create.isPending}
                  aria-label="新建简历"
                />
              }
            >
              {creatingMode === 'new' ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Plus className="size-4" />
              )}
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={8}>
              新建简历
            </TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-9 rounded-lg text-[#5A6ACF] hover:bg-[#EEF0FF]"
                  onClick={handleCreateFromOverview}
                  disabled={create.isPending}
                  aria-label="从简历概况创建"
                />
              }
            >
              {creatingMode === 'overview' ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <BookUser className="size-4" />
              )}
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={8}>
              {overviewSummary.hasContent
                ? `从简历概况创建（${overviewSummary.brief}）`
                : '从简历概况创建（去个人中心填写）'}
            </TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-9 rounded-lg text-[#565A78] hover:bg-[#F6F7FB] hover:text-[#14152B]"
                  onClick={() => setImportOpen(true)}
                  disabled={create.isPending}
                  aria-label="导入简历"
                />
              }
            >
              <Upload className="size-4" />
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={8}>
              导入简历（PDF / Word / Markdown / 粘贴）
            </TooltipContent>
          </Tooltip>
        </div>
      ) : (
        <div className="shrink-0">
          <div className="flex items-center justify-between px-4 pt-4 pb-2">
            <span className="text-[12px] font-bold tracking-wide text-[#565A78]">
              我的简历
            </span>
            <div className="flex items-center gap-1">
              <Tooltip>
                <TooltipTrigger
                  render={
                    <button
                      type="button"
                      onClick={handleCreateNew}
                      disabled={create.isPending}
                      aria-label="新建简历"
                      className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] font-medium text-[#5A6ACF] transition-colors hover:bg-[#EEF0FF] disabled:opacity-50"
                    />
                  }
                >
                  {creatingMode === 'new' ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Plus className="size-3.5" />
                  )}
                  <span>新建</span>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={6}>
                  新建简历并开启 Agent 对话
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger
                  render={
                    <button
                      type="button"
                      onClick={() => setImportOpen(true)}
                      disabled={create.isPending}
                      aria-label="导入简历"
                      className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] font-medium text-[#565A78] transition-colors hover:bg-[#F6F7FB] hover:text-[#14152B] disabled:opacity-50"
                    />
                  }
                >
                  <Upload className="size-3.5" />
                  <span>导入</span>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={6}>
                  导入 PDF / Word (.docx) / Markdown 或粘贴纯文本
                </TooltipContent>
              </Tooltip>
            </div>
          </div>

          <div className="px-3 pb-2.5">
            <Tooltip>
              <TooltipTrigger
                render={
                  <button
                    type="button"
                    onClick={handleCreateFromOverview}
                    disabled={create.isPending}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[12px] font-medium transition-colors disabled:opacity-50',
                      overviewSummary.hasContent
                        ? 'border-[#5A6ACF]/25 bg-[#EEF0FF]/55 text-[#5A6ACF] hover:border-[#5A6ACF]/45 hover:bg-[#EEF0FF]'
                        : 'border-dashed border-[#E7E9F3] bg-[#FAFBFF] text-[#565A78] hover:border-[#5A6ACF]/35 hover:bg-[#EEF0FF]/40 hover:text-[#5A6ACF]',
                    )}
                  />
                }
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  {creatingMode === 'overview' ? (
                    <Loader2 className="size-3.5 shrink-0 animate-spin" />
                  ) : (
                    <BookUser className="size-3.5 shrink-0" />
                  )}
                  <span className="truncate">从简历概况创建</span>
                </span>
                {!overviewQuery.isLoading && !overviewSummary.hasContent ? (
                  <span className="shrink-0 text-[10.5px] text-[#8C8FA8]">
                    去填写
                  </span>
                ) : null}
              </TooltipTrigger>
              <TooltipContent side="right" sideOffset={8}>
                {overviewSummary.hasContent
                  ? `一次性复制到新简历（${overviewSummary.brief}），与概况互不影响`
                  : '前往个人中心填写「简历概况」底稿，填好后可一键初始化新简历'}
              </TooltipContent>
            </Tooltip>
          </div>
        </div>
      )}

      <SidebarResumeList
        resumes={resumes}
        isLoading={list.isLoading}
        collapsed={collapsed}
        pathname={pathname}
        onNavigate={onNavigate}
        onRename={(id, title) => rename.mutate({ id, title })}
        onDuplicate={openDuplicateDialog}
        onDelete={setPendingDelete}
      />

      <SidebarUserMenu collapsed={collapsed} onNavigate={onNavigate} />

      <DuplicateResumeDialog
        pendingDuplicate={pendingDuplicate}
        title={duplicateTitle}
        onTitleChange={setDuplicateTitle}
        targetJd={duplicateTargetJd}
        onTargetJdChange={setDuplicateTargetJd}
        includeSourceJd={includeSourceJd}
        onIncludeSourceJdChange={setIncludeSourceJd}
        isPending={duplicate.isPending}
        onClose={() => setPendingDuplicate(null)}
        onConfirm={handleConfirmDuplicate}
      />

      <DeleteResumeDialog
        pendingDelete={pendingDelete}
        isPending={remove.isPending}
        onClose={() => setPendingDelete(null)}
        onConfirm={(id) => remove.mutate(id)}
      />
    </div>
  )
}
