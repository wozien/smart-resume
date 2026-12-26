'use client'

import {
  Check,
  ChevronDown,
  Code2,
  Download,
  Eye,
  FileCode2,
  FileText,
  GitCompareArrows,
  History,
  Loader2,
} from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import type { TemplateId } from '@/lib/constants'
import type { StreamingDraftState } from '@/lib/resume-copilot'
import { cn } from '@/lib/utils'

export type ArtifactMode = 'preview' | 'source' | 'diff'
export type SaveStatus = 'idle' | 'saving' | 'saved'

/**
 * 视图切换按钮：宽屏默认展示「图标 + 文案」，右栏变窄时切换为纯图标并启用 hover Tooltip。
 */
function ModeSwitchButton({
  active,
  compact,
  label,
  tooltip,
  ariaLabel,
  hasIndicator = false,
  accentWhenInactive = false,
  onClick,
  icon,
}: {
  active: boolean
  compact: boolean
  label: string
  tooltip: string
  ariaLabel: string
  hasIndicator?: boolean
  accentWhenInactive?: boolean
  onClick: () => void
  icon: ReactNode
}) {
  const button = (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      aria-label={ariaLabel}
      onClick={onClick}
      className={cn(
        'relative inline-flex h-7 shrink-0 items-center justify-center rounded-lg text-[12px] font-semibold whitespace-nowrap transition-all outline-none focus-visible:ring-2 focus-visible:ring-[#5A6ACF]/40',
        compact ? 'w-7 px-0' : 'gap-1.5 px-2.5',
        active
          ? 'bg-white text-[#5A6ACF] shadow-2xs'
          : accentWhenInactive
            ? 'text-[#5A6ACF]/85 hover:text-[#5A6ACF]'
            : 'text-[#565A78] hover:text-[#14152B]',
      )}
    >
      {icon}
      {compact ? null : <span>{label}</span>}
      {hasIndicator ? (
        <span
          className={cn(
            'size-1.5 rounded-full bg-[#5A6ACF]',
            compact && 'absolute top-1 right-1',
          )}
        />
      ) : null}
    </button>
  )

  // 文案已展开时不再弹出重复提示，避免遮挡操作区
  if (!compact) return button

  return (
    <Tooltip>
      <TooltipTrigger render={button} />
      <TooltipContent side="bottom" sideOffset={6}>
        {tooltip}
      </TooltipContent>
    </Tooltip>
  )
}

export function ArtifactToolbar({
  effectiveMode,
  onModeChange,
  hasPendingProposal,
  streamingDraft,
  aiSyncing,
  saveStatus,
  templateId,
  onTemplateChange,
  revisionCount,
  onOpenRevisions,
  emptyBody,
  exportingFormat,
  onExport,
}: {
  effectiveMode: ArtifactMode
  onModeChange: (mode: ArtifactMode) => void
  hasPendingProposal: boolean
  streamingDraft: StreamingDraftState | null
  aiSyncing: boolean
  saveStatus: SaveStatus
  templateId: TemplateId
  onTemplateChange: (templateId: TemplateId) => void
  revisionCount: number
  onOpenRevisions: () => void
  emptyBody: boolean
  exportingFormat: 'pdf' | 'docx' | null
  onExport: (format: 'pdf' | 'docx') => void
}) {
  const headerRef = useRef<HTMLElement>(null)
  const [headerWidth, setHeaderWidth] = useState<number | null>(null)

  // 监听右栏顶栏实际宽度（包含拖拽分割线变化），低于阈值时切换为纯图标模式
  useEffect(() => {
    const el = headerRef.current
    if (!el) return
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width
      if (typeof width === 'number' && width > 0) {
        setHeaderWidth(width)
      }
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // 默认未测量完成前保持「图标 + 文案」，避免首屏闪烁
  const compactSwitch =
    headerWidth !== null && headerWidth < (hasPendingProposal ? 550 : 480)

  return (
    <header
      ref={headerRef}
      className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[#E7E9F3] bg-white px-3.5 sm:px-5"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <div
          role="radiogroup"
          aria-label="简历显示模式切换"
          className="flex shrink-0 items-center rounded-xl border border-[#E7E9F3] bg-[#F6F7FB] p-0.5"
        >
          {hasPendingProposal ? (
            <ModeSwitchButton
              active={effectiveMode === 'diff'}
              compact={compactSwitch}
              label="变更对比"
              tooltip="变更对比（有待确认提案）"
              ariaLabel="变更对比"
              hasIndicator
              accentWhenInactive
              onClick={() => onModeChange('diff')}
              icon={<GitCompareArrows className="size-3.5 shrink-0" />}
            />
          ) : null}

          <ModeSwitchButton
            active={effectiveMode === 'preview'}
            compact={compactSwitch}
            label="预览"
            tooltip="预览"
            ariaLabel="预览"
            onClick={() => onModeChange('preview')}
            icon={<Eye className="size-3.5 shrink-0" />}
          />

          <ModeSwitchButton
            active={effectiveMode === 'source'}
            compact={compactSwitch}
            label="Markdown"
            tooltip="Markdown 源码"
            ariaLabel="Markdown 源码"
            onClick={() => onModeChange('source')}
            icon={<Code2 className="size-3.5 shrink-0" />}
          />
        </div>

        {streamingDraft ? (
          <span className="hidden shrink-0 items-center gap-1.5 rounded-full bg-[#EEF0FF] px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap text-[#5A6ACF] sm:inline-flex">
            <Loader2 className="size-3 animate-spin" />
            AI 正在撰写预览…
          </span>
        ) : aiSyncing ? (
          <span className="hidden shrink-0 items-center gap-1.5 rounded-full bg-[#EEF0FF] px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap text-[#5A6ACF] sm:inline-flex">
            <Loader2 className="size-3 animate-spin" />
            AI 提案中…
          </span>
        ) : saveStatus === 'saving' ? (
          <span className="hidden shrink-0 items-center gap-1 text-[11px] whitespace-nowrap text-[#8C8FA8] sm:inline-flex">
            <Loader2 className="size-3 animate-spin" />
            保存中…
          </span>
        ) : saveStatus === 'saved' ? (
          <span className="hidden shrink-0 items-center gap-1 text-[11px] whitespace-nowrap text-[#027A48] sm:inline-flex">
            <Check className="size-3 text-[#12B76A]" />
            已保存
          </span>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <select
          aria-label="简历排版模板"
          className="h-8 rounded-lg border border-[#E7E9F3] bg-white px-2.5 text-[12px] font-medium text-[#14152B] outline-none focus-visible:border-[#5A6ACF]"
          value={templateId}
          onChange={(event) =>
            onTemplateChange(event.target.value as TemplateId)
          }
        >
          <option value="single">单栏模板</option>
          <option value="double">双栏模板</option>
        </select>

        <Button
          variant="outline"
          size="sm"
          className="h-8 gap-1.5 rounded-lg bg-white px-2.5 text-[12px]"
          onClick={onOpenRevisions}
          title="查看多版本修订历史与对比恢复"
        >
          <History className="size-3.5" />
          <span className="hidden sm:inline">修订历史</span>
          {revisionCount > 0 ? (
            <span className="rounded-full bg-[#EEF0FF] px-1.5 py-0 text-[10px] font-semibold text-[#5A6ACF]">
              {revisionCount}
            </span>
          ) : null}
        </Button>

        {emptyBody ? (
          <Tooltip>
            <TooltipTrigger
              render={<span className="inline-flex cursor-not-allowed" />}
            >
              <Button
                variant="outline"
                size="sm"
                disabled
                aria-label="正文为空，暂不可导出"
                className="pointer-events-none h-8 gap-1 rounded-lg bg-white px-2.5 text-[12px]"
              >
                <Download className="size-3.5" />
                <span>导出</span>
                <ChevronDown className="size-3 text-[#8C8FA8]" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={6}>
              正文为空，请先撰写或导入内容后再导出
            </TooltipContent>
          </Tooltip>
        ) : (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="outline"
                  size="sm"
                  disabled={exportingFormat !== null}
                  title="导出 PDF 或 Word"
                  className="h-8 gap-1 rounded-lg bg-white px-2.5 text-[12px]"
                />
              }
            >
              {exportingFormat !== null ? (
                <>
                  <Loader2 className="size-3.5 animate-spin text-[#5A6ACF]" />
                  <span>导出中…</span>
                </>
              ) : (
                <>
                  <Download className="size-3.5" />
                  <span>导出</span>
                  <ChevronDown className="size-3 text-[#8C8FA8]" />
                </>
              )}
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              sideOffset={6}
              className="w-40 rounded-xl border border-[#E7E9F3] bg-white p-1 shadow-lg"
            >
              <DropdownMenuItem
                onClick={() => onExport('pdf')}
                className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-[12px] font-medium text-[#14152B]"
              >
                <FileText className="size-3.5 text-[#5A6ACF]" />
                导出 PDF (.pdf)
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => onExport('docx')}
                className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-[12px] font-medium text-[#14152B]"
              >
                <FileCode2 className="size-3.5 text-[#5A6ACF]" />
                导出 Word (.docx)
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </header>
  )
}
