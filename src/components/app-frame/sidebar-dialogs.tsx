'use client'

import { Copy, Loader2, Target } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { MAX_TARGET_JD_LENGTH } from '@/lib/resume-jd'
import type { ResumeListItem } from '@/lib/types'

export function DuplicateResumeDialog({
  pendingDuplicate,
  title,
  onTitleChange,
  targetJd,
  onTargetJdChange,
  includeSourceJd,
  onIncludeSourceJdChange,
  isPending,
  onClose,
  onConfirm,
}: {
  pendingDuplicate: ResumeListItem | null
  title: string
  onTitleChange: (value: string) => void
  targetJd: string
  onTargetJdChange: (value: string) => void
  includeSourceJd: boolean
  onIncludeSourceJdChange: (checked: boolean) => void
  isPending: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  return (
    <Dialog
      open={pendingDuplicate !== null}
      onOpenChange={(open) => {
        if (!open && !isPending) onClose()
      }}
    >
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Copy className="size-4 text-[#5A6ACF]" />
            复制派生新简历
          </DialogTitle>
          <DialogDescription>
            基于「{pendingDuplicate?.title}
            」复制一份独立简历（保留正文与排版模板，开启全新对话上下文），方便“一职一简历”定向投递。
          </DialogDescription>
        </DialogHeader>

        <form
          className="space-y-4 py-1"
          onSubmit={(event) => {
            event.preventDefault()
            onConfirm()
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="duplicate-resume-title">新简历标题</Label>
            <Input
              id="duplicate-resume-title"
              maxLength={60}
              value={title}
              onChange={(event) => onTitleChange(event.target.value)}
              placeholder="例如：张三 - 高级前端（字节跳动）"
              autoFocus
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label
                htmlFor="duplicate-resume-jd"
                className="inline-flex items-center gap-1"
              >
                <Target className="size-3.5 text-[#5A6ACF]" />
                新目标岗位 JD（可选）
              </Label>
              <span className="text-[11px] text-[#8C8FA8]">
                也可稍后在工作台绑定
              </span>
            </div>
            <Textarea
              id="duplicate-resume-jd"
              rows={4}
              maxLength={MAX_TARGET_JD_LENGTH}
              value={targetJd}
              onChange={(event) => onTargetJdChange(event.target.value)}
              placeholder="顺手粘贴新投递岗位的 JD，复制后将自动绑定，可直接做匹配度诊断与定向改写…"
              className="max-h-44 resize-y text-[12.5px] leading-relaxed"
            />
          </div>

          {pendingDuplicate?.hasTargetJd && !targetJd.trim() ? (
            <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-[#565A78] select-none">
              <input
                type="checkbox"
                checked={includeSourceJd}
                onChange={(event) =>
                  onIncludeSourceJdChange(event.target.checked)
                }
                className="size-3.5 rounded border-[#CBD5E1] accent-[#5A6ACF]"
              />
              <span>同时继承原简历已绑定的目标岗位 JD</span>
            </label>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isPending}
            >
              取消
            </Button>
            <Button
              type="submit"
              disabled={isPending}
              className="bg-[#5A6ACF] text-white hover:bg-[#4f5dbb]"
            >
              {isPending ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  复制中…
                </>
              ) : (
                '确认复制并打开'
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function DeleteResumeDialog({
  pendingDelete,
  isPending,
  onClose,
  onConfirm,
}: {
  pendingDelete: ResumeListItem | null
  isPending: boolean
  onClose: () => void
  onConfirm: (id: string) => void
}) {
  return (
    <Dialog
      open={pendingDelete !== null}
      onOpenChange={(open) => !open && onClose()}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>删除这份简历？</DialogTitle>
          <DialogDescription>
            「{pendingDelete?.title}」的正文、对话和修订会一起消失，无法恢复。
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isPending}>
            取消
          </Button>
          <Button
            variant="destructive"
            onClick={() => pendingDelete && onConfirm(pendingDelete.id)}
            disabled={isPending}
          >
            {isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                删除中…
              </>
            ) : (
              '删除'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
