'use client'

import { useChat } from '@ai-sdk/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { DefaultChatTransport, type UIMessage } from 'ai'
import { AlertCircle } from 'lucide-react'
import Link from 'next/link'
import { useParams, useSearchParams } from 'next/navigation'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { toast } from 'sonner'
import { AgentChatPane } from '@/components/agent-chat-pane'
import { AppFrame, AppFrameNavButtons } from '@/components/app-frame'
import {
  ResumeArtifactPane,
  type ArtifactMode,
  type SaveStatus,
} from '@/components/resume-artifact-pane'
import { ResumeJdSheet } from '@/components/resume-jd-sheet'
import { ResumeRevisionSheet } from '@/components/resume-revision-sheet'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/lib/api'
import { useAppearanceConfig } from '@/lib/appearance-config'
import type { TemplateId } from '@/lib/constants'
import { takePendingPrompt } from '@/lib/pending-prompt'
import {
  composeMessageWithQuotes,
  extractStreamingDraftPreview,
  type SectionCopilotAction,
} from '@/lib/resume-copilot'
import { buildJdChecklistRewritePrompt } from '@/lib/resume-jd'
import { EMPTY_OVERVIEW, summarizeOverview } from '@/lib/resume-overview'
import { findSectionLocation } from '@/lib/resume-sections'
import type {
  JdOptimizationItem,
  ModelConfigPublic,
  ResumeDetail,
  ResumeJdDiagnosis,
  ResumeMessageMetadata,
  ResumeOverview,
  ResumeProposal,
  SelectedResumeQuote,
} from '@/lib/types'
import { cn } from '@/lib/utils'

const RIGHT_PANE_WIDTH_KEY = 'workspace-right-pane-width'
const MIN_CHAT_PANE = 360
// 保证右栏顶栏（图标切换 + 模板 + 修订历史 + 导出）及 Diff 操作栏不被裁切
const MIN_RIGHT_PANE = 420
const DEFAULT_RIGHT_PANE = 560
const RESIZE_STEP = 24

function readRightPaneWidth(): number {
  try {
    const stored = window.localStorage.getItem(RIGHT_PANE_WIDTH_KEY)
    const parsed = stored ? Number(stored) : Number.NaN
    if (Number.isFinite(parsed) && parsed >= MIN_RIGHT_PANE) return parsed
  } catch {
    // private mode / quota
  }
  return DEFAULT_RIGHT_PANE
}

function persistRightPaneWidth(width: number) {
  try {
    window.localStorage.setItem(RIGHT_PANE_WIDTH_KEY, String(Math.round(width)))
  } catch {
    // private mode / quota
  }
}

function clampRightPaneWidth(next: number, containerWidth: number) {
  const maxRight = Math.max(MIN_RIGHT_PANE, containerWidth - MIN_CHAT_PANE)
  return Math.min(maxRight, Math.max(MIN_RIGHT_PANE, next))
}

function toUiMessages(detail: ResumeDetail): UIMessage[] {
  return detail.messages.map((message) => {
    const metadata: ResumeMessageMetadata | undefined =
      message.toolParts && message.toolParts.length > 0
        ? { toolParts: message.toolParts }
        : undefined
    return {
      id: message.id,
      role: message.role,
      parts: [{ type: 'text' as const, text: message.content }],
      metadata,
    }
  })
}

const BODY_PROPOSAL_TOOLS = new Set<string>([
  'tool-writeResumeBody',
  'tool-updateSection',
  'tool-replaceResumeSnippet',
])

function hasRunningResumeTool(messages: UIMessage[]): boolean {
  const last = messages.at(-1)
  if (!last || last.role !== 'assistant') return false
  return last.parts.some((part) => {
    const candidate = part as { type?: string; state?: string }
    return (
      typeof candidate.type === 'string' &&
      BODY_PROPOSAL_TOOLS.has(candidate.type) &&
      (candidate.state === 'input-streaming' ||
        candidate.state === 'input-available')
    )
  })
}

function WorkspaceSkeleton() {
  return (
    <div
      className="flex h-full w-full overflow-hidden bg-[#F6F7FB]"
      aria-label="正在加载简历工作台"
    >
      {/* 中栏 Agent 对话骨架屏 */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-[#E7E9F3] bg-white px-4 sm:px-5">
          <div className="flex items-center gap-2.5">
            <AppFrameNavButtons />
            <Skeleton className="h-5 w-40 rounded-md" />
            <Skeleton className="hidden h-5 w-16 rounded-full sm:block" />
          </div>
          <Skeleton className="h-8 w-24 rounded-lg" />
        </div>

        <div className="flex-1 overflow-hidden px-4 py-8 sm:px-6">
          <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
            <div className="flex justify-end">
              <Skeleton className="h-11 w-64 rounded-2xl" />
            </div>
            <div className="flex items-start gap-3">
              <Skeleton className="size-7 shrink-0 rounded-lg" />
              <div className="flex-1 space-y-2.5 rounded-2xl border border-[#E7E9F3] bg-white p-4">
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            </div>
            <div className="flex justify-end">
              <Skeleton className="h-10 w-52 rounded-2xl" />
            </div>
            <div className="flex items-start gap-3">
              <Skeleton className="size-7 shrink-0 rounded-lg" />
              <div className="flex-1 space-y-2 rounded-2xl border border-[#E7E9F3] bg-white p-4">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            </div>
          </div>
        </div>

        <div className="shrink-0 px-4 pb-4 sm:px-6">
          <div className="mx-auto w-full max-w-2xl rounded-2xl border border-[#E7E9F3] bg-white p-3.5">
            <Skeleton className="h-12 w-full rounded-lg" />
            <div className="mt-3 flex items-center justify-between">
              <Skeleton className="h-5 w-32 rounded-full" />
              <Skeleton className="size-8 rounded-full" />
            </div>
          </div>
        </div>
      </div>

      {/* 右栏简历预览/源码骨架屏 */}
      <div className="hidden h-full w-[48%] max-w-[780px] min-w-[420px] flex-col border-l border-[#E7E9F3] bg-[#F6F7FB] lg:flex">
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-[#E7E9F3] bg-white px-5">
          <Skeleton className="h-8 w-40 rounded-xl" />
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-24 rounded-lg" />
            <Skeleton className="h-8 w-20 rounded-lg" />
          </div>
        </div>

        <div className="flex-1 overflow-hidden p-6">
          <div className="mx-auto h-full max-w-[740px] rounded-2xl border border-[#E7E9F3] bg-white p-8">
            <div className="flex flex-col items-center gap-2 border-b border-[#F1F2F8] pb-5">
              <Skeleton className="h-6 w-32" />
              <Skeleton className="h-3.5 w-64" />
            </div>
            <div className="mt-6 space-y-6">
              {[0, 1, 2].map((section) => (
                <div key={section} className="space-y-2.5">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-3.5 w-full" />
                  <Skeleton className="h-3.5 w-11/12" />
                  <Skeleton className="h-3.5 w-3/4" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function WorkspacePage() {
  const params = useParams<{ id: string }>()
  const id = params.id
  const resume = useQuery({
    queryKey: ['resume', id],
    queryFn: () => api<ResumeDetail>(`/api/resumes/${id}`),
  })

  if (resume.isLoading) {
    return (
      <AppFrame fullBleed>
        <WorkspaceSkeleton />
      </AppFrame>
    )
  }

  if (resume.error || !resume.data) {
    return (
      <AppFrame fullBleed>
        <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-[#FEF3F2] text-[#B42318]">
            <AlertCircle className="size-6" />
          </div>
          <p className="text-[15px] font-bold text-[#14152B]">
            {resume.error?.message ?? '未找到这份简历'}
          </p>
          <p className="text-[13px] text-[#8C8FA8]">
            该简历可能已被删除或无权访问，可从左侧选择其它简历或回到首页新建。
          </p>
          <Link href="/" className="mt-1">
            <Button variant="outline" className="h-9 rounded-xl bg-white">
              返回新对话首页
            </Button>
          </Link>
        </div>
      </AppFrame>
    )
  }

  return <WorkspaceReady key={id} id={id} detail={resume.data} />
}

function WorkspaceReady({ id, detail }: { id: string; detail: ResumeDetail }) {
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()
  const appearance = useAppearanceConfig()
  const initialMode: ArtifactMode =
    searchParams.get('mode') === 'source'
      ? 'source'
      : detail.pendingProposal
        ? 'diff'
        : 'preview'

  const [title, setTitle] = useState(detail.title)
  const [body, setBody] = useState(detail.body)
  const [targetJd, setTargetJd] = useState(detail.targetJd)
  const [jdDiagnosis, setJdDiagnosis] = useState<ResumeJdDiagnosis | null>(
    detail.jdDiagnosis,
  )
  const [jdSheetOpen, setJdSheetOpen] = useState(false)
  const [pendingProposal, setPendingProposal] = useState<ResumeProposal | null>(
    detail.pendingProposal,
  )
  const [revisionCount, setRevisionCount] = useState(detail.revisionCount)
  const [revisionsOpen, setRevisionsOpen] = useState(false)
  const [quotedSelections, setQuotedSelections] = useState<
    SelectedResumeQuote[]
  >([])
  const [chatFocusSignal, setChatFocusSignal] = useState(0)
  const [chatPrefill, setChatPrefill] = useState<{
    id: number
    text: string
  } | null>(null)
  const [templateId, setTemplateId] = useState<TemplateId>(detail.lastTemplateId)
  const [artifactMode, setArtifactMode] = useState<ArtifactMode>(initialMode)
  const [rightPaneOpen, setRightPaneOpen] = useState(true)
  const [rightPaneWidth, setRightPaneWidth] = useState(readRightPaneWidth)
  const [resizing, setResizing] = useState(false)
  const splitRef = useRef<HTMLDivElement>(null)
  const [mobileTab, setMobileTab] = useState<'chat' | 'artifact'>(
    searchParams.get('mode') === 'source' ? 'artifact' : 'chat',
  )
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
  const [exportingFormat, setExportingFormat] = useState<'pdf' | 'docx' | null>(
    null,
  )
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const unsavedBodyRef = useRef<string | null>(null)
  const localBodyVersionRef = useRef(0)
  const lastProposalIdRef = useRef<string | null>(
    detail.pendingProposal?.id ?? null,
  )

  const modelConfig = useQuery({
    queryKey: ['model-config'],
    queryFn: () => api<ModelConfigPublic>('/api/me/model-config'),
  })

  const overviewQuery = useQuery({
    queryKey: ['resume-overview'],
    queryFn: () => api<ResumeOverview>('/api/me/resume-overview'),
  })
  const overviewSummary = summarizeOverview(overviewQuery.data ?? EMPTY_OVERVIEW)

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current)
      }
    }
  }, [])

  const flushPendingBodySave = useCallback(async () => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current)
      saveTimerRef.current = null
    }
    const pending = unsavedBodyRef.current
    if (pending === null) return
    unsavedBodyRef.current = null
    try {
      await api(`/api/resumes/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ body: pending }),
      })
      setSaveStatus('saved')
      void queryClient.invalidateQueries({ queryKey: ['resumes'] })
    } catch (err) {
      setSaveStatus('idle')
      toast.error(err instanceof Error ? err.message : '保存正文失败')
    }
  }, [id, queryClient])

  function handleBodyChange(nextBody: string) {
    localBodyVersionRef.current += 1
    setBody(nextBody)
    unsavedBodyRef.current = nextBody
    setSaveStatus('saving')
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current)
    }
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null
      const toSave = unsavedBodyRef.current
      if (toSave === null) return
      unsavedBodyRef.current = null
      void api(`/api/resumes/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ body: toSave }),
      })
        .then(() => {
          setSaveStatus('saved')
          void queryClient.invalidateQueries({ queryKey: ['resumes'] })
        })
        .catch((err: Error) => {
          setSaveStatus('idle')
          toast.error(err.message)
        })
    }, 600)
  }

  const syncResumeFromServer = useCallback(() => {
    const capturedVersion = localBodyVersionRef.current
    void queryClient
      .fetchQuery({
        queryKey: ['resume', id],
        queryFn: () => api<ResumeDetail>(`/api/resumes/${id}`),
      })
      .then((fresh) => {
        // Guard against clobbering concurrent local manual edits
        if (
          unsavedBodyRef.current === null &&
          localBodyVersionRef.current === capturedVersion
        ) {
          setBody(fresh.body)
        }
        setTitle(fresh.title)
        setTargetJd(fresh.targetJd)
        setJdDiagnosis(fresh.jdDiagnosis)
        setTemplateId(fresh.lastTemplateId)
        setRevisionCount(fresh.revisionCount)
        setPendingProposal(fresh.pendingProposal)

        const nextProposalId = fresh.pendingProposal?.id ?? null
        if (nextProposalId && nextProposalId !== lastProposalIdRef.current) {
          lastProposalIdRef.current = nextProposalId
          setRightPaneOpen(true)
          setArtifactMode('diff')
        } else {
          lastProposalIdRef.current = nextProposalId
        }
      })
      .catch(() => {
        void queryClient.invalidateQueries({ queryKey: ['resume', id] })
      })
    void queryClient.invalidateQueries({ queryKey: ['resumes'] })
  }, [id, queryClient])

  const transport = useMemo(
    () => new DefaultChatTransport({ api: `/api/resumes/${id}/messages` }),
    [id],
  )

  const chat = useChat({
    id,
    messages: toUiMessages(detail),
    transport,
    onFinish: () => {
      syncResumeFromServer()
    },
    onError: (err) => toast.error(err.message),
  })

  // 如果是从首页欢迎框带着首条消息新建跳转过来的简历，自动触发首条对话
  const { sendMessage } = chat
  useEffect(() => {
    const pending = takePendingPrompt(id)
    if (pending) {
      void sendMessage({ text: pending })
    }
  }, [id, sendMessage])

  async function handleSendChatMessage(
    text: string,
    options?: { includeOverview?: boolean },
  ) {
    chat.clearError()
    await flushPendingBodySave()
    if (options?.includeOverview) {
      void chat.sendMessage({ text }, { body: { includeOverview: true } })
    } else {
      void chat.sendMessage({ text })
    }
  }

  function handleStopChat() {
    chat.stop()
    toast.info('已停止生成')
    // Sync any completed proposal or partial persisted message after abort settles
    setTimeout(() => {
      syncResumeFromServer()
    }, 350)
  }

  async function handleRegenerateMessage(messageId?: string) {
    chat.clearError()
    await flushPendingBodySave()
    void chat.regenerate(messageId ? { messageId } : undefined)
  }

  async function handleEditAndResendMessage(
    messageId: string,
    nextText: string,
  ) {
    const targetIndex = chat.messages.findIndex((msg) => msg.id === messageId)
    if (targetIndex === -1) return
    chat.clearError()
    await flushPendingBodySave()
    chat.setMessages(chat.messages.slice(0, targetIndex))
    void chat.sendMessage(
      { text: nextText },
      { body: { replaceFromMessageId: messageId } },
    )
  }

  async function handleRegenerateProposalOnLatest() {
    if (resolveProposal.isPending) return
    await flushPendingBodySave()
    try {
      await api(`/api/resumes/${id}/proposal`, {
        method: 'POST',
        body: JSON.stringify({ action: 'reject' }),
      })
      setPendingProposal(null)
      lastProposalIdRef.current = null
      if (chat.messages.length > 0) {
        chat.clearError()
        void chat.regenerate()
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '重置提案失败')
    }
  }

  const resolveProposal = useMutation({
    mutationFn: (
      payload:
        | {
            action: 'accept'
            resolvedBody: string
            acceptedCount: number
            totalCount: number
          }
        | { action: 'reject' },
    ) =>
      api<{
        ok?: boolean
        title?: string
        body?: string
        previousBody?: string | null
        revisionCount?: number
      }>(`/api/resumes/${id}/proposal`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (data, variables) => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current)
        saveTimerRef.current = null
      }
      unsavedBodyRef.current = null
      setPendingProposal(null)
      lastProposalIdRef.current = null
      setArtifactMode('preview')

      if (variables.action === 'accept' && typeof data.body === 'string') {
        setBody(data.body)
        if (typeof data.title === 'string' && data.title.trim()) {
          setTitle(data.title)
        }
        if (typeof data.revisionCount === 'number') {
          setRevisionCount(data.revisionCount)
        }
        setSaveStatus('saved')
        toast.success('已采纳变更并记录到修订历史')
      } else {
        toast.info('已放弃本次变更提案')
      }

      void queryClient.invalidateQueries({ queryKey: ['resume', id] })
      void queryClient.invalidateQueries({ queryKey: ['resume-revisions', id] })
      void queryClient.invalidateQueries({ queryKey: ['resumes'] })
    },
    onError: (err) => toast.error(err.message),
  })

  async function saveTitle() {
    const next = title.trim()
    if (!next) {
      setTitle(detail.title)
      return
    }
    if (next === detail.title) return
    try {
      await api(`/api/resumes/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ title: next }),
      })
      void queryClient.invalidateQueries({ queryKey: ['resumes'] })
      void queryClient.invalidateQueries({ queryKey: ['resume', id] })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存标题失败')
    }
  }

  async function changeTemplate(next: TemplateId) {
    setTemplateId(next)
    try {
      await api(`/api/resumes/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ lastTemplateId: next }),
      })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存模板失败')
    }
  }

  async function exportFile(format: 'pdf' | 'docx') {
    if (exportingFormat !== null) return
    setExportingFormat(format)
    try {
      // 将当前网页预览外观配置一并下发，确保导出文件与预览所见即所得
      const style = {
        accentTheme: appearance.accentTheme,
        previewFontFamily: appearance.previewFontFamily,
        previewFontSize: appearance.previewFontSize,
        previewLineHeight: appearance.previewLineHeight,
        previewLetterSpacing: appearance.previewLetterSpacing,
        previewSectionGap: appearance.previewSectionGap,
      }
      const res = await fetch(`/api/resumes/${id}/export`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ format, templateId, style }),
      })
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(data.error ?? '导出失败')
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${title || 'resume'}.${format === 'pdf' ? 'pdf' : 'docx'}`
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '导出失败')
    } finally {
      setExportingFormat(null)
    }
  }

  const configured = modelConfig.data?.configured === true
  const emptyBody = body.trim().length === 0
  const chatBusy = chat.status === 'submitted' || chat.status === 'streaming'
  const aiSyncing = chatBusy && hasRunningResumeTool(chat.messages)
  const streamingDraft = useMemo(() => {
    if (!chatBusy) return null
    const base = pendingProposal ? pendingProposal.proposedBody : body
    return extractStreamingDraftPreview(chat.messages, base)
  }, [chatBusy, chat.messages, pendingProposal, body])

  const wasStreamingDraftRef = useRef(false)
  useEffect(() => {
    const isNowStreaming = streamingDraft !== null
    if (isNowStreaming && !wasStreamingDraftRef.current) {
      setRightPaneOpen(true)
      setArtifactMode((prev) =>
        prev === 'source' && !emptyBody ? prev : 'preview',
      )
    }
    wasStreamingDraftRef.current = isNowStreaming
  }, [streamingDraft, emptyBody])

  function handleInspectPreview() {
    setRightPaneOpen(true)
    setArtifactMode('preview')
    setMobileTab('artifact')
  }

  function handleInspectDiff() {
    setRightPaneOpen(true)
    setArtifactMode(pendingProposal ? 'diff' : 'preview')
    setMobileTab('artifact')
  }

  const handleQuoteSelection = useCallback(
    (quote: SelectedResumeQuote) => {
      const duplicated = quotedSelections.some(
        (item) =>
          item.startLine === quote.startLine &&
          item.endLine === quote.endLine &&
          item.text === quote.text,
      )
      setMobileTab('chat')
      setChatFocusSignal((count) => count + 1)
      if (duplicated) {
        toast.info('该片段已在对话框中引用')
        return
      }
      // 内联芯片更紧凑，支持同时引用最多 8 处片段
      setQuotedSelections((prev) => [...prev.slice(-7), quote])
      const lineLabel =
        quote.startLine === quote.endLine
          ? `L${quote.startLine}`
          : `L${quote.startLine}-${quote.endLine}`
      toast.success(`已插入内联引用「${quote.section}·${lineLabel}」`)
    },
    [quotedSelections],
  )

  function handleCompressToOnePage(estimatedPages: number) {
    if (!configured) {
      toast.warning('请先在设置中配置模型密钥')
      return
    }
    if (chatBusy) {
      toast.info('AI 正在回复中，请稍候或先停止当前生成')
      return
    }
    const prompt = `当前简历按 A4 排版约占 ${estimatedPages.toFixed(1)} 页，已超出 1 页纸。请通读全文，识别冗长表述、重复修饰和低相关信息，在不删减核心经历与真实数据的前提下精简压缩篇幅，使其自然控制在 A4 1 页内，并调用正文工具生成 Diff 变更提案供我确认。`
    setMobileTab('chat')
    void handleSendChatMessage(prompt)
  }

  function handleInlineAskAction(
    quote: SelectedResumeQuote,
    instruction: string,
  ) {
    if (!configured) {
      toast.warning('请先在设置中配置模型密钥')
      return
    }
    if (chatBusy) {
      toast.info('AI 正在回复中，请稍候或先停止当前生成')
      return
    }
    const composed = composeMessageWithQuotes([quote], instruction)
    setMobileTab('chat')
    void handleSendChatMessage(composed)
  }

  function handleSectionAction(
    sectionTitle: string,
    action: SectionCopilotAction,
  ) {
    if (!configured) {
      toast.warning('请先在设置中配置模型密钥')
      return
    }
    if (chatBusy) {
      toast.info('AI 正在回复中，请稍候或先停止当前生成')
      return
    }
    const location = findSectionLocation(body, sectionTitle)
    if (!location) {
      toast.error(`未在当前正文中找到「${sectionTitle}」章节`)
      return
    }

    const quote: SelectedResumeQuote = {
      id: `section-${sectionTitle}-${location.startLine}-${location.endLine}-${crypto.randomUUID().slice(0, 6)}`,
      section: sectionTitle,
      startLine: location.startLine,
      endLine: location.endLine,
      text: location.content || location.fullBlock,
    }

    // 章节「按 JD 改写」：若已绑定目标 JD 则直接发起定向改写，免去重复粘贴
    if (action.id === 'jd' && targetJd.trim().length > 0) {
      const instruction = `请结合本简历已绑定的目标岗位 JD 要求，针对性改写以上「${sectionTitle}」章节以突出高匹配关键词与相关性；严禁编造事实（需补充指标用占位符标出），并调用 updateSection 生成修改提案。`
      const composed = composeMessageWithQuotes([quote], instruction)
      setMobileTab('chat')
      void handleSendChatMessage(composed)
      return
    }

    const instruction = action.buildInstruction(sectionTitle)

    if (action.mode === 'prefill') {
      setQuotedSelections((prev) => {
        const exists = prev.some(
          (item) =>
            item.section === quote.section &&
            item.startLine === quote.startLine &&
            item.endLine === quote.endLine,
        )
        if (exists) return prev
        return [...prev.slice(-7), quote]
      })
      setChatPrefill({ id: Date.now(), text: instruction })
      setMobileTab('chat')
      setChatFocusSignal((count) => count + 1)
      toast.info(
        `已附带「${sectionTitle}」上下文，粘贴目标岗位 JD 后发送（或点击顶栏「目标 JD」长期绑定）`,
      )
      return
    }

    const composed = composeMessageWithQuotes([quote], instruction)
    setMobileTab('chat')
    void handleSendChatMessage(composed)
  }

  function handleExecuteJdChecklist(
    items: JdOptimizationItem[],
    diagnosis: ResumeJdDiagnosis,
  ) {
    if (items.length === 0) return
    if (!configured) {
      toast.warning('请先在设置中配置模型密钥')
      return
    }
    if (chatBusy) {
      toast.info('AI 正在回复中，请稍候或先停止当前生成')
      return
    }
    const prompt = buildJdChecklistRewritePrompt(items, diagnosis)
    setMobileTab('chat')
    void handleSendChatMessage(prompt)
  }

  const applyRightPaneWidth = useCallback((next: number) => {
    const containerWidth = splitRef.current?.getBoundingClientRect().width ?? 0
    const clamped = clampRightPaneWidth(next, containerWidth || next)
    setRightPaneWidth(clamped)
    persistRightPaneWidth(clamped)
    return clamped
  }, [])

  function handleResizePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return
    event.preventDefault()
    const handle = event.currentTarget
    handle.setPointerCapture(event.pointerId)
    setResizing(true)
  }

  function handleResizePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    const container = splitRef.current?.getBoundingClientRect()
    if (!container) return
    applyRightPaneWidth(container.right - event.clientX)
  }

  function handleResizePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    event.currentTarget.releasePointerCapture(event.pointerId)
    setResizing(false)
  }

  function handleResizeKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      applyRightPaneWidth(rightPaneWidth + RESIZE_STEP)
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      applyRightPaneWidth(rightPaneWidth - RESIZE_STEP)
    } else if (event.key === 'Home') {
      event.preventDefault()
      applyRightPaneWidth(MIN_RIGHT_PANE)
    } else if (event.key === 'End') {
      event.preventDefault()
      const containerWidth = splitRef.current?.getBoundingClientRect().width ?? 0
      applyRightPaneWidth(containerWidth - MIN_CHAT_PANE)
    }
  }

  return (
    <AppFrame fullBleed>
      <div
        ref={splitRef}
        className={cn(
          'flex h-full w-full overflow-hidden',
          resizing && 'cursor-col-resize select-none',
        )}
      >
        {/* 中间栏：沉浸式简历 Agent 对话区 */}
        <div
          className={cn(
            'h-full min-w-0 flex-1 overflow-hidden',
            mobileTab === 'chat' ? 'flex' : 'hidden lg:flex',
          )}
        >
          <AgentChatPane
            title={title}
            onTitleChange={setTitle}
            onTitleSave={() => void saveTitle()}
            emptyBody={emptyBody}
            configured={configured}
            configLoading={modelConfig.isLoading}
            messages={chat.messages}
            status={chat.status}
            chatError={chat.error}
            onClearError={() => chat.clearError()}
            onSendMessage={(text, options) =>
              void handleSendChatMessage(text, options)
            }
            overviewSummary={overviewSummary}
            overviewLoading={overviewQuery.isLoading}
            onStop={handleStopChat}
            onRegenerate={(messageId) => void handleRegenerateMessage(messageId)}
            onEditMessage={(messageId, nextText) =>
              void handleEditAndResendMessage(messageId, nextText)
            }
            rightPaneOpen={rightPaneOpen}
            onToggleRightPane={() => setRightPaneOpen((open) => !open)}
            mobileTab={mobileTab}
            onMobileTabChange={setMobileTab}
            activeProposalId={pendingProposal?.id ?? null}
            onInspectDiff={handleInspectDiff}
            onInspectPreview={handleInspectPreview}
            quotedSelections={quotedSelections}
            onRemoveQuote={(quoteId) =>
              setQuotedSelections((prev) =>
                prev.filter((item) => item.id !== quoteId),
              )
            }
            onClearQuotes={() => setQuotedSelections([])}
            focusSignal={chatFocusSignal}
            draftPrefill={chatPrefill}
            hasTargetJd={targetJd.trim().length > 0}
            jdScore={jdDiagnosis?.score ?? null}
            onOpenJdPanel={() => {
              void flushPendingBodySave()
              setJdSheetOpen(true)
            }}
            onExecuteJdChecklist={handleExecuteJdChecklist}
          />
        </div>

        {rightPaneOpen ? (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="调整对话栏与简历栏宽度"
            aria-valuemin={MIN_RIGHT_PANE}
            aria-valuemax={1200}
            aria-valuenow={Math.round(rightPaneWidth)}
            tabIndex={0}
            onPointerDown={handleResizePointerDown}
            onPointerMove={handleResizePointerMove}
            onPointerUp={handleResizePointerUp}
            onPointerCancel={handleResizePointerUp}
            onKeyDown={handleResizeKeyDown}
            className={cn(
              'relative z-20 hidden w-px shrink-0 cursor-col-resize touch-none bg-border outline-none lg:block',
              'before:pointer-events-none before:absolute before:inset-y-0 before:left-1/2 before:w-px before:-translate-x-1/2 before:bg-border before:content-[""]',
              'hover:before:w-0.5 hover:before:bg-[#5A6ACF] focus-visible:before:w-0.5 focus-visible:before:bg-[#5A6ACF]',
              'after:absolute after:inset-y-0 after:left-0 after:-right-3 after:content-[""]',
              resizing && 'before:w-0.5 before:bg-[#5A6ACF]',
            )}
          />
        ) : null}

        {/* 最右栏：简历预览与 Markdown 源码合一面板 */}
        <div
          className={cn(
            'h-full flex-col overflow-hidden bg-[#F6F7FB]',
            mobileTab === 'artifact' ? 'flex w-full' : 'hidden',
            rightPaneOpen
              ? 'lg:flex lg:w-(--right-pane-width) lg:min-w-[420px] lg:shrink-0'
              : 'lg:hidden',
          )}
          style={
            {
              '--right-pane-width': `${rightPaneWidth}px`,
            } as CSSProperties
          }
        >
          {/* 小屏下处于「简历」视图时提供返回对话的顶栏切换 */}
          <div className="flex h-12 shrink-0 items-center justify-between border-b border-[#E7E9F3] bg-white px-3 lg:hidden">
            <div className="flex min-w-0 items-center gap-1.5">
              <AppFrameNavButtons />
              <span className="truncate text-[14px] font-bold text-[#14152B]">
                {title}
              </span>
            </div>
            <div
              role="tablist"
              aria-label="工作区视图切换"
              className="flex rounded-lg border border-[#E7E9F3] bg-[#F6F7FB] p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={false}
                onClick={() => setMobileTab('chat')}
                className="rounded-md px-2.5 py-1 text-[12px] font-semibold text-[#565A78]"
              >
                对话
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={true}
                onClick={() => setMobileTab('artifact')}
                className="rounded-md bg-white px-2.5 py-1 text-[12px] font-semibold text-[#5A6ACF] shadow-2xs"
              >
                简历
              </button>
            </div>
          </div>

          <ResumeArtifactPane
            mode={artifactMode}
            onModeChange={setArtifactMode}
            body={body}
            onBodyChange={handleBodyChange}
            templateId={templateId}
            onTemplateChange={(next) => void changeTemplate(next)}
            pendingProposal={pendingProposal}
            resolvingProposal={resolveProposal.isPending}
            onAcceptProposal={({ resolvedBody, acceptedCount, totalCount }) =>
              resolveProposal.mutate({
                action: 'accept',
                resolvedBody,
                acceptedCount,
                totalCount,
              })
            }
            onRejectProposal={() =>
              resolveProposal.mutate({ action: 'reject' })
            }
            onRegenerateProposalOnLatest={
              chat.messages.length > 0 && configured
                ? () => void handleRegenerateProposalOnLatest()
                : undefined
            }
            revisionCount={revisionCount}
            onOpenRevisions={() => {
              void flushPendingBodySave()
              setRevisionsOpen(true)
            }}
            exportingFormat={exportingFormat}
            onExport={(format) => void exportFile(format)}
            saveStatus={saveStatus}
            aiSyncing={aiSyncing}
            streamingDraft={streamingDraft}
            copilotDisabled={!configured || chatBusy}
            onStopAi={handleStopChat}
            onQuoteSelection={handleQuoteSelection}
            onSectionAction={handleSectionAction}
            onInlineAskAction={handleInlineAskAction}
            onCompressToOnePage={handleCompressToOnePage}
          />
        </div>
      </div>

      <ResumeJdSheet
        resumeId={id}
        open={jdSheetOpen}
        onOpenChange={setJdSheetOpen}
        targetJd={targetJd}
        jdDiagnosis={jdDiagnosis}
        currentBody={pendingProposal ? pendingProposal.proposedBody : body}
        configured={configured}
        chatBusy={chatBusy}
        onTargetJdSaved={(nextJd) => {
          setTargetJd(nextJd)
          if (!nextJd) {
            setJdDiagnosis(null)
          }
        }}
        onDiagnosisUpdated={(data) => {
          setTargetJd(data.targetJd)
          setJdDiagnosis(data.diagnosis)
        }}
        onExecuteChecklist={handleExecuteJdChecklist}
      />

      <ResumeRevisionSheet
        resumeId={id}
        open={revisionsOpen}
        onOpenChange={setRevisionsOpen}
        currentBody={body}
        templateId={templateId}
        onRestored={(data) => {
          if (saveTimerRef.current) {
            clearTimeout(saveTimerRef.current)
            saveTimerRef.current = null
          }
          unsavedBodyRef.current = null
          setBody(data.body)
          setPendingProposal(null)
          lastProposalIdRef.current = null
          setRevisionCount(data.revisionCount)
          setArtifactMode('preview')
          setSaveStatus('saved')
        }}
        onRevisionCountChange={setRevisionCount}
      />
    </AppFrame>
  )
}
