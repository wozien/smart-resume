'use client'

import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Check,
  ChevronDown,
  ChevronUp,
  KeyRound,
  Loader2,
  Pencil,
  Save,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { toast } from 'sonner'
import { JdDiagnosisCard } from '@/components/jd-diagnosis-card'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { api } from '@/lib/api'
import {
  isJdDiagnosisStale,
  MAX_TARGET_JD_LENGTH,
  MIN_TARGET_JD_LENGTH,
} from '@/lib/resume-jd'
import type { JdOptimizationItem, ResumeJdDiagnosis } from '@/lib/types'

/**
 * 简历级目标岗位 JD 绑定与匹配度诊断抽屉面板。
 * 支持粘贴/保存/清空当前简历的目标 JD、触发 AI 结构化匹配度诊断，
 * 以及勾选优化清单后一键送入 Agent 对话执行定向改写。
 */
export function ResumeJdSheet({
  resumeId,
  open,
  onOpenChange,
  targetJd,
  jdDiagnosis,
  currentBody,
  configured,
  chatBusy,
  onTargetJdSaved,
  onDiagnosisUpdated,
  onExecuteChecklist,
}: {
  resumeId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  targetJd: string
  jdDiagnosis: ResumeJdDiagnosis | null
  currentBody: string
  configured: boolean
  chatBusy: boolean
  onTargetJdSaved: (nextJd: string) => void
  onDiagnosisUpdated: (data: {
    diagnosis: ResumeJdDiagnosis
    targetJd: string
  }) => void
  onExecuteChecklist: (
    items: JdOptimizationItem[],
    diagnosis: ResumeJdDiagnosis,
  ) => void
}) {
  const queryClient = useQueryClient()
  const [draftJd, setDraftJd] = useState(targetJd)
  const [syncedSourceJd, setSyncedSourceJd] = useState(targetJd)
  // 已有诊断报告且 JD 已绑定时默认折叠输入框，优先把可视空间留给诊断结论与优化清单
  const [jdCollapsed, setJdCollapsed] = useState(
    () => Boolean(jdDiagnosis) && Boolean(targetJd.trim()),
  )

  // 当服务端保存的 targetJd 在外部变更（如切换简历或重置）时同步草稿
  if (syncedSourceJd !== targetJd) {
    setSyncedSourceJd(targetJd)
    setDraftJd(targetJd)
    if (!targetJd.trim()) {
      setJdCollapsed(false)
    }
  }

  const trimmedDraft = draftJd.trim()
  const isDirty = trimmedDraft !== targetJd.trim()
  const emptyBody = currentBody.trim().length === 0
  const jdTooShort = trimmedDraft.length < MIN_TARGET_JD_LENGTH
  const showCollapsedJd = jdCollapsed && Boolean(targetJd.trim()) && !isDirty

  const { jdChanged, bodyChanged } = isJdDiagnosisStale(
    jdDiagnosis,
    trimmedDraft || targetJd,
    currentBody,
  )
  const staleHint =
    jdChanged && bodyChanged
      ? '目标 JD 与简历正文均已更新，建议点击「重新诊断匹配度」刷新结果'
      : jdChanged
        ? '目标 JD 内容已变更，建议点击「重新诊断匹配度」刷新关键词与优化清单'
        : bodyChanged
          ? '简历正文已有较大幅度更新，可重新诊断查看最新匹配度'
          : null

  const saveJd = useMutation({
    mutationFn: (nextJd: string) =>
      api<{ ok: boolean }>(`/api/resumes/${resumeId}`, {
        method: 'PATCH',
        body: JSON.stringify({ targetJd: nextJd }),
      }),
    onSuccess: (_data, nextJd) => {
      const clean = nextJd.trim()
      setSyncedSourceJd(clean)
      setDraftJd(clean)
      if (!clean) setJdCollapsed(false)
      onTargetJdSaved(clean)
      void queryClient.invalidateQueries({ queryKey: ['resume', resumeId] })
      void queryClient.invalidateQueries({ queryKey: ['resumes'] })
      toast.success(
        clean
          ? '已保存目标 JD，后续 AI 润色将自动参考'
          : '已清空目标岗位 JD',
      )
    },
    onError: (err) => toast.error(err.message),
  })

  const diagnose = useMutation({
    mutationFn: (jdText: string) =>
      api<{ diagnosis: ResumeJdDiagnosis; targetJd: string }>(
        `/api/resumes/${resumeId}/jd-diagnose`,
        {
          method: 'POST',
          body: JSON.stringify({ targetJd: jdText }),
        },
      ),
    onSuccess: (data) => {
      setSyncedSourceJd(data.targetJd)
      setDraftJd(data.targetJd)
      setJdCollapsed(true)
      onDiagnosisUpdated(data)
      void queryClient.invalidateQueries({ queryKey: ['resume', resumeId] })
      void queryClient.invalidateQueries({ queryKey: ['resumes'] })
      toast.success(`匹配度诊断完成：当前匹配度 ${data.diagnosis.score} 分`)
    },
    onError: (err) => toast.error(err.message),
  })

  const canDiagnose =
    configured && !emptyBody && !jdTooShort && !diagnose.isPending

  function handleDiagnose() {
    if (!canDiagnose) return
    diagnose.mutate(trimmedDraft)
  }

  function handleExecute(
    items: JdOptimizationItem[],
    diagnosis: ResumeJdDiagnosis,
  ) {
    onOpenChange(false)
    onExecuteChecklist(items, diagnosis)
  }

  // 提取折叠态预览首行/摘要文本
  const jdPreviewText = trimmedDraft.replace(/\s+/g, ' ').trim()

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      {/* 使用 data-[side=right]: 前缀覆盖 SheetContent 默认的 sm:max-w-sm（384px）窄宽限制 */}
      <SheetContent
        side="right"
        className="flex h-full flex-col gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[660px]"
      >
        <SheetHeader className="shrink-0 border-b border-[#E7E9F3] bg-white py-4 pr-12 pl-5 dark:border-[#23283B] dark:bg-[#161926]">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#EEF0FF] text-[#5A6ACF] dark:bg-[#1E2436] dark:text-[#A5B4FC]">
              <Target className="size-4.5" />
            </div>
            <div className="min-w-0 flex-1">
              <SheetTitle className="text-[15.5px] font-bold tracking-tight text-[#14152B] dark:text-[#F1F5F9]">
                目标岗位 JD 与匹配度诊断
              </SheetTitle>
              <SheetDescription className="mt-0.5 text-[12px] leading-relaxed text-[#8C8FA8]">
                绑定投递岗位的 JD，AI 每次润色将自动围绕岗位要求定制，并支持一键评估匹配度与定向改写。
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        <div className="pane-scroll flex-1 space-y-4 overflow-y-auto bg-[#F6F7FB] p-5 dark:bg-[#0F111A]">
          {/* 目标岗位 JD 输入与保存区 */}
          <section className="rounded-2xl border border-[#E7E9F3] bg-white p-4 shadow-[0_1px_3px_rgba(20,21,43,.03)] dark:border-[#23283B] dark:bg-[#161926]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[13px] font-bold whitespace-nowrap text-[#14152B] dark:text-[#F1F5F9]">
                  目标岗位描述（JD）
                </span>
                {targetJd.trim() && !isDirty ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF3] px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-[#027A48] dark:bg-[#052E16] dark:text-[#86EFAC]">
                    <Check className="size-3 shrink-0" />
                    已绑定 · 自动注入对话
                  </span>
                ) : isDirty ? (
                  <span className="rounded-full bg-[#FFFAEB] px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-[#B54708] dark:bg-[#431407] dark:text-[#FDBA74]">
                    未保存修改
                  </span>
                ) : null}
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <span className="font-mono text-[11px] whitespace-nowrap text-[#8C8FA8]">
                  {draftJd.length} / {MAX_TARGET_JD_LENGTH}
                </span>
                {targetJd.trim() && !isDirty ? (
                  <button
                    type="button"
                    onClick={() => setJdCollapsed((prev) => !prev)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E7E9F3] bg-[#FAFBFF] px-2 py-0.5 text-[11.5px] font-medium whitespace-nowrap text-[#565A78] transition-colors hover:border-[#5A6ACF]/40 hover:bg-[#EEF0FF] hover:text-[#5A6ACF] dark:border-[#23283B] dark:bg-[#121521] dark:text-[#94A3B8]"
                  >
                    {showCollapsedJd ? (
                      <>
                        <Pencil className="size-3" />
                        <span>编辑 JD</span>
                        <ChevronDown className="size-3" />
                      </>
                    ) : (
                      <>
                        <span>收起</span>
                        <ChevronUp className="size-3" />
                      </>
                    )}
                  </button>
                ) : null}
              </div>
            </div>

            {showCollapsedJd ? (
              <div className="mt-2.5 space-y-3">
                <button
                  type="button"
                  onClick={() => setJdCollapsed(false)}
                  title="点击展开查看或编辑完整 JD"
                  className="block w-full rounded-xl border border-[#E7E9F3] bg-[#FAFBFF] px-3 py-2.5 text-left text-[12.5px] leading-relaxed text-[#565A78] transition-colors hover:border-[#5A6ACF]/35 hover:bg-[#EEF0FF]/35 dark:border-[#23283B] dark:bg-[#121521] dark:text-[#CBD5E1]"
                >
                  <span className="line-clamp-2">{jdPreviewText}</span>
                </button>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={saveJd.isPending || diagnose.isPending}
                    onClick={() => saveJd.mutate('')}
                    className="h-8 gap-1 rounded-xl px-2.5 text-[12px] text-[#8C8FA8] hover:bg-[#FEF3F2] hover:text-[#B42318]"
                  >
                    <Trash2 className="size-3.5" />
                    清空 JD
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    disabled={!canDiagnose}
                    onClick={handleDiagnose}
                    className="h-8 gap-1.5 rounded-xl bg-[#5A6ACF] px-3.5 text-[12px] font-semibold text-white hover:bg-[#4f5dbb] disabled:opacity-50"
                  >
                    {diagnose.isPending ? (
                      <>
                        <Loader2 className="size-3.5 animate-spin" />
                        正在诊断匹配度…
                      </>
                    ) : (
                      <>
                        <Sparkles className="size-3.5" />
                        {jdDiagnosis ? '重新诊断匹配度' : '开始匹配度诊断'}
                      </>
                    )}
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <Textarea
                  rows={6}
                  maxLength={MAX_TARGET_JD_LENGTH}
                  value={draftJd}
                  onChange={(event) => setDraftJd(event.target.value)}
                  placeholder="粘贴目标岗位的职位职责、任职要求、加分项等完整 JD 文本……&#10;&#10;保存后，每次让 Agent 润色或改写都会自动结合这份 JD 突出匹配经历。"
                  className="mt-2.5 max-h-56 min-h-[128px] resize-y rounded-xl border-[#E7E9F3] bg-[#FAFBFF] text-[13px] leading-relaxed text-[#14152B] placeholder:text-[#8C8FA8] focus-visible:border-[#5A6ACF] dark:border-[#23283B] dark:bg-[#121521] dark:text-[#F1F5F9]"
                />

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={
                        !isDirty || saveJd.isPending || diagnose.isPending
                      }
                      onClick={() => saveJd.mutate(draftJd)}
                      className="h-8 gap-1.5 rounded-xl bg-white px-3 text-[12px] dark:bg-[#121521]"
                    >
                      {saveJd.isPending ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Save className="size-3.5" />
                      )}
                      保存 JD
                    </Button>

                    {targetJd.trim() || draftJd.trim() ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={saveJd.isPending || diagnose.isPending}
                        onClick={() => {
                          if (targetJd.trim()) {
                            saveJd.mutate('')
                          } else {
                            setDraftJd('')
                          }
                        }}
                        className="h-8 gap-1 rounded-xl px-2.5 text-[12px] text-[#8C8FA8] hover:bg-[#FEF3F2] hover:text-[#B42318]"
                      >
                        <Trash2 className="size-3.5" />
                        清空
                      </Button>
                    ) : null}
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    disabled={!canDiagnose}
                    onClick={handleDiagnose}
                    className="h-8 gap-1.5 rounded-xl bg-[#5A6ACF] px-3.5 text-[12px] font-semibold text-white hover:bg-[#4f5dbb] disabled:opacity-50"
                  >
                    {diagnose.isPending ? (
                      <>
                        <Loader2 className="size-3.5 animate-spin" />
                        正在诊断匹配度…
                      </>
                    ) : (
                      <>
                        <Sparkles className="size-3.5" />
                        {jdDiagnosis ? '重新诊断匹配度' : '开始匹配度诊断'}
                      </>
                    )}
                  </Button>
                </div>
              </>
            )}

            {!configured ? (
              <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#F79009]/30 bg-[#FFFAEB] px-3 py-2 text-[12px] text-[#B54708]">
                <span className="inline-flex items-center gap-1.5">
                  <KeyRound className="size-3.5 shrink-0" />
                  需先配置模型密钥才可执行 AI 匹配度诊断
                </span>
                <Link
                  href="/settings?tab=model"
                  onClick={() => onOpenChange(false)}
                  className="shrink-0 font-semibold underline"
                >
                  去配置
                </Link>
              </div>
            ) : emptyBody ? (
              <p className="mt-2.5 text-[11.5px] text-[#8C8FA8]">
                提示：当前简历正文为空，请先起草或导入简历后再运行匹配度诊断；你可以先保存目标 JD，AI 在创建采访时也会自动贴合该岗位提问。
              </p>
            ) : jdTooShort && trimmedDraft.length > 0 ? (
              <p className="mt-2.5 text-[11.5px] text-[#B54708]">
                请输入至少 {MIN_TARGET_JD_LENGTH} 个字的岗位要求后再开始诊断。
              </p>
            ) : null}
          </section>

          {/* 匹配度诊断结果卡片（抽屉内统一由上方主按钮触发重诊，避免卡片内重复出现重诊按钮） */}
          {diagnose.isPending && !jdDiagnosis ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-[#E7E9F3] bg-white px-6 py-12 text-center dark:border-[#23283B] dark:bg-[#161926]">
              <Loader2 className="size-7 animate-spin text-[#5A6ACF]" />
              <p className="mt-3 text-[13.5px] font-semibold text-[#14152B] dark:text-[#F1F5F9]">
                正在逐项比对岗位 JD 与当前简历…
              </p>
              <p className="mt-1 text-[12px] text-[#8C8FA8]">
                正在提取关键词命中情况、经历相关性与定向优化清单
              </p>
            </div>
          ) : jdDiagnosis ? (
            <JdDiagnosisCard
              diagnosis={jdDiagnosis}
              staleHint={staleHint}
              rewriteDisabled={!configured || chatBusy}
              rewriteDisabledReason={
                !configured
                  ? '请先配置模型密钥'
                  : chatBusy
                    ? 'AI 正在生成中，请稍候'
                    : undefined
              }
              onExecuteChecklist={handleExecute}
            />
          ) : (
            <div className="rounded-2xl border border-dashed border-[#E7E9F3] bg-white/75 px-5 py-8 text-center dark:border-[#23283B] dark:bg-[#161926]/60">
              <div className="mx-auto mb-2.5 flex size-10 items-center justify-center rounded-2xl bg-[#EEF0FF] text-[#5A6ACF] dark:bg-[#1E2436] dark:text-[#A5B4FC]">
                <Target className="size-5" />
              </div>
              <p className="text-[13.5px] font-bold text-[#14152B] dark:text-[#F1F5F9]">
                尚未生成 JD 匹配度诊断
              </p>
              <p className="mx-auto mt-1 max-w-sm text-[12px] leading-relaxed text-[#8C8FA8]">
                在上方粘贴目标岗位 JD 并点击「开始匹配度诊断」，即可获得关键词覆盖分析、经历相关性排序建议以及可勾选的一键改写清单。
              </p>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
