'use client'

import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ClipboardPaste,
  FileCode2,
  FileText,
  FileType2,
  Loader2,
  Sparkles,
  Upload,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useRef, useState, type DragEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { setPendingPrompt } from '@/lib/pending-prompt'
import { cn } from '@/lib/utils'

type ImportResponse = {
  id: string
  title: string
  mode: 'markdown' | 'ai-cleanup' | 'raw-fallback'
  charCount: number
  initialPrompt: string | null
  modelConfigured: boolean
}

const ACCEPTED_EXTENSIONS = '.md,.markdown,.pdf,.docx,.txt'

export function ImportResumeDialog({
  open,
  onOpenChange,
  onImported,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onImported?: () => void
}) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const fileRef = useRef<HTMLInputElement>(null)
  const [tab, setTab] = useState<'file' | 'paste'>('file')
  const [dragging, setDragging] = useState(false)
  const [rawText, setRawText] = useState('')
  const [customTitle, setCustomTitle] = useState('')

  function handleSuccess(data: ImportResponse) {
    void queryClient.invalidateQueries({ queryKey: ['resumes'] })
    onOpenChange(false)
    onImported?.()
    setRawText('')
    setCustomTitle('')

    if (data.mode === 'ai-cleanup' && data.initialPrompt) {
      setPendingPrompt(data.id, data.initialPrompt)
      toast.success(
        `已提取 ${data.charCount} 字，正在交由 AI 整理为标准 5 章节 Markdown…`,
      )
      router.push(`/resumes/${data.id}`)
      return
    }

    if (data.mode === 'raw-fallback') {
      toast.info(
        '已提取文本至源码区；配置模型后可一键交由 AI 整理为标准 5 章节排版',
      )
      router.push(`/resumes/${data.id}?mode=source`)
      return
    }

    toast.success('已导入 Markdown 简历')
    router.push(`/resumes/${data.id}`)
  }

  const importFile = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData()
      formData.append('file', file)
      const res = await fetch('/api/resumes/import', {
        method: 'POST',
        body: formData,
      })
      const data = (await res.json().catch(() => ({}))) as ImportResponse & {
        error?: string
      }
      if (!res.ok) {
        throw new Error(data.error || '导入文件失败')
      }
      return data
    },
    onSuccess: handleSuccess,
    onError: (err) => toast.error(err.message),
  })

  const importPaste = useMutation({
    mutationFn: async (payload: { rawText: string; title?: string }) => {
      const res = await fetch('/api/resumes/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = (await res.json().catch(() => ({}))) as ImportResponse & {
        error?: string
      }
      if (!res.ok) {
        throw new Error(data.error || '导入文本失败')
      }
      return data
    },
    onSuccess: handleSuccess,
    onError: (err) => toast.error(err.message),
  })

  const busy = importFile.isPending || importPaste.isPending

  function submitFile(file: File | undefined) {
    if (!file || busy) return
    importFile.mutate(file)
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setDragging(false)
    const file = event.dataTransfer.files?.[0]
    submitFile(file)
  }

  function handlePasteSubmit() {
    if (busy) return
    const trimmed = rawText.trim()
    if (trimmed.length < 10) {
      toast.warning('请粘贴至少 10 个字以上的旧简历内容')
      return
    }
    importPaste.mutate({
      rawText: trimmed,
      title: customTitle.trim() || undefined,
    })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!busy) onOpenChange(next)
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[16px]">
            <Upload className="size-4 text-[#5A6ACF]" />
            导入已有简历
          </DialogTitle>
          <DialogDescription>
            支持上传 PDF、Word（.docx）、Markdown（.md）或直接粘贴纯文本，提取后自动整理为标准 5 章节简历。
          </DialogDescription>
        </DialogHeader>

        {/* 切换：上传文件 / 粘贴纯文本 */}
        <div
          role="tablist"
          aria-label="简历导入方式"
          className="grid grid-cols-2 gap-1 rounded-xl border border-[#E7E9F3] bg-[#F6F7FB] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'file'}
            disabled={busy}
            onClick={() => setTab('file')}
            className={cn(
              'inline-flex h-8 items-center justify-center gap-1.5 rounded-lg text-[13px] font-semibold transition-all',
              tab === 'file'
                ? 'bg-white text-[#5A6ACF] shadow-2xs'
                : 'text-[#565A78] hover:text-[#14152B]',
            )}
          >
            <Upload className="size-3.5" />
            上传文件
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'paste'}
            disabled={busy}
            onClick={() => setTab('paste')}
            className={cn(
              'inline-flex h-8 items-center justify-center gap-1.5 rounded-lg text-[13px] font-semibold transition-all',
              tab === 'paste'
                ? 'bg-white text-[#5A6ACF] shadow-2xs'
                : 'text-[#565A78] hover:text-[#14152B]',
            )}
          >
            <ClipboardPaste className="size-3.5" />
            粘贴旧简历文本
          </button>
        </div>

        {tab === 'file' ? (
          <div className="space-y-3">
            <input
              ref={fileRef}
              type="file"
              accept={ACCEPTED_EXTENSIONS}
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                submitFile(file)
              }}
            />

            <div
              role="button"
              tabIndex={0}
              onClick={() => !busy && fileRef.current?.click()}
              onKeyDown={(event) => {
                if ((event.key === 'Enter' || event.key === ' ') && !busy) {
                  event.preventDefault()
                  fileRef.current?.click()
                }
              }}
              onDragOver={(event) => {
                event.preventDefault()
                setDragging(true)
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              className={cn(
                'flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-9 text-center transition-all outline-none focus-visible:border-[#5A6ACF]',
                dragging
                  ? 'border-[#5A6ACF] bg-[#EEF0FF]/70'
                  : 'border-[#E7E9F3] bg-[#FAFBFF] hover:border-[#5A6ACF]/50 hover:bg-[#EEF0FF]/40',
                busy && 'pointer-events-none opacity-70',
              )}
            >
              {importFile.isPending ? (
                <>
                  <Loader2 className="mb-3 size-8 animate-spin text-[#5A6ACF]" />
                  <p className="text-[14px] font-semibold text-[#14152B]">
                    正在解析文件内容…
                  </p>
                  <p className="mt-1 text-[12px] text-[#8C8FA8]">
                    PDF / Word 提取完成后将自动进入工作台清洗排版
                  </p>
                </>
              ) : (
                <>
                  <div className="mb-3 flex size-11 items-center justify-center rounded-2xl bg-[#EEF0FF] text-[#5A6ACF]">
                    <Upload className="size-5" />
                  </div>
                  <p className="text-[14px] font-semibold text-[#14152B]">
                    点击选择文件，或将简历拖拽到此处
                  </p>
                  <p className="mt-1 text-[12px] text-[#8C8FA8]">
                    单个文件不超过 10MB
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#E7E9F3] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#565A78]">
                      <FileText className="size-3 text-[#E11D48]" />
                      PDF (.pdf)
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#E7E9F3] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#565A78]">
                      <FileCode2 className="size-3 text-[#2563EB]" />
                      Word (.docx)
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#E7E9F3] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#565A78]">
                      <FileType2 className="size-3 text-[#5A6ACF]" />
                      Markdown (.md)
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#E7E9F3] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#565A78]">
                      纯文本 (.txt)
                    </span>
                  </div>
                </>
              )}
            </div>

            <p className="flex items-start gap-1.5 rounded-xl bg-[#F6F7FB] px-3 py-2 text-[11.5px] leading-relaxed text-[#565A78]">
              <Sparkles className="mt-0.5 size-3.5 shrink-0 text-[#5A6ACF]" />
              <span>
                <code>.md</code> 将直接载入工作区；<strong>PDF / Word / 纯文本</strong> 会在服务端提取文字后自动交由 Agent 清洗整理为规范的 5 章节 Markdown（忠实原文，绝不编造经历）。
              </span>
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="import-paste-title">简历标题（可选）</Label>
              <Input
                id="import-paste-title"
                placeholder="留空则由 AI 整理后自动命名为「姓名 - 目标岗位」"
                value={customTitle}
                disabled={busy}
                onChange={(event) => setCustomTitle(event.target.value)}
                className="h-9"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="import-paste-body">粘贴旧简历内容</Label>
                <span className="font-mono text-[11px] text-[#8C8FA8]">
                  {rawText.trim().length} 字
                </span>
              </div>
              <Textarea
                id="import-paste-body"
                rows={8}
                disabled={busy}
                value={rawText}
                onChange={(event) => setRawText(event.target.value)}
                placeholder="直接粘贴招聘网站导出的纯文本简历、旧版文档内容或自我经历草稿…"
                className="max-h-64 min-h-40 resize-y text-[13px] leading-relaxed"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => onOpenChange(false)}
              >
                取消
              </Button>
              <Button
                type="button"
                disabled={busy || rawText.trim().length < 10}
                onClick={handlePasteSubmit}
                className="gap-1.5 bg-[#5A6ACF] text-white hover:bg-[#4f5dbb]"
              >
                {importPaste.isPending ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    正在导入…
                  </>
                ) : (
                  <>
                    <Sparkles className="size-3.5" />
                    导入并交由 AI 整理
                  </>
                )}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
