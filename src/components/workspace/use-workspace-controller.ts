'use client'

import { useChat } from '@ai-sdk/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { DefaultChatTransport } from 'ai'
import { useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import type {
  ArtifactMode,
  SaveStatus,
} from '@/components/resume-artifact-pane'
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
  ResumeOverview,
  ResumeProposal,
  SelectedResumeQuote,
} from '@/lib/types'
import {
  exportResumeDocument,
  hasRunningResumeTool,
  toUiMessages,
} from './workspace-helpers'

/**
 * 封装简历工作台的核心状态、自动保存、AI 对话、变更提案与 JD/引用联动逻辑，
 * 使 WorkspacePage 聚焦于三栏布局与子组件编排。
 */
export function useWorkspaceController(id: string, detail: ResumeDetail) {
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
  const [templateId, setTemplateId] = useState<TemplateId>(
    detail.lastTemplateId,
  )
  const [artifactMode, setArtifactMode] = useState<ArtifactMode>(initialMode)
  const [rightPaneOpen, setRightPaneOpen] = useState(true)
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
  const overviewSummary = summarizeOverview(
    overviewQuery.data ?? EMPTY_OVERVIEW,
  )

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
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
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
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
        // 避免并发本地手改被服务端旧快照覆盖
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
    onFinish: () => syncResumeFromServer(),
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
    // 停止后延时同步，确保后端中止落库的部分消息或提案一致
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

  async function handleClearMessages() {
    if (chatBusy) return
    try {
      await api(`/api/resumes/${id}/messages`, { method: 'DELETE' })
      chat.clearError()
      chat.setMessages([])
      setQuotedSelections([])
      void queryClient.invalidateQueries({ queryKey: ['resume', id] })
      toast.success('已清空历史对话，简历正文已完整保留')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '清空对话失败')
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
      await exportResumeDocument({
        resumeId: id,
        title,
        format,
        templateId,
        appearance,
      })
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

  function ensureCopilotReady(): boolean {
    if (!configured) {
      toast.warning('请先在设置中配置模型密钥')
      return false
    }
    if (chatBusy) {
      toast.info('AI 正在回复中，请稍候或先停止当前生成')
      return false
    }
    return true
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
    if (!ensureCopilotReady()) return
    const prompt = `当前简历按 A4 排版约占 ${estimatedPages.toFixed(1)} 页，已超出 1 页纸。请通读全文，识别冗长表述、重复修饰和低相关信息，在不删减核心经历与真实数据的前提下精简压缩篇幅，使其自然控制在 A4 1 页内，并调用正文工具生成 Diff 变更提案供我确认。`
    setMobileTab('chat')
    void handleSendChatMessage(prompt)
  }

  function handleInlineAskAction(
    quote: SelectedResumeQuote,
    instruction: string,
  ) {
    if (!ensureCopilotReady()) return
    const composed = composeMessageWithQuotes([quote], instruction)
    setMobileTab('chat')
    void handleSendChatMessage(composed)
  }

  function handleSectionAction(
    sectionTitle: string,
    action: SectionCopilotAction,
  ) {
    if (!ensureCopilotReady()) return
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
        return exists ? prev : [...prev.slice(-7), quote]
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
    if (items.length === 0 || !ensureCopilotReady()) return
    const prompt = buildJdChecklistRewritePrompt(items, diagnosis)
    setMobileTab('chat')
    void handleSendChatMessage(prompt)
  }

  function handleRevisionRestored(data: {
    body: string
    revisionCount: number
  }) {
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
  }

  return {
    title,
    setTitle,
    body,
    targetJd,
    setTargetJd,
    jdDiagnosis,
    setJdDiagnosis,
    jdSheetOpen,
    setJdSheetOpen,
    pendingProposal,
    revisionCount,
    setRevisionCount,
    revisionsOpen,
    setRevisionsOpen,
    quotedSelections,
    setQuotedSelections,
    chatFocusSignal,
    chatPrefill,
    templateId,
    artifactMode,
    setArtifactMode,
    rightPaneOpen,
    setRightPaneOpen,
    mobileTab,
    setMobileTab,
    saveStatus,
    exportingFormat,
    configured,
    configLoading: modelConfig.isLoading,
    overviewSummary,
    overviewLoading: overviewQuery.isLoading,
    emptyBody,
    chat,
    chatBusy,
    aiSyncing,
    streamingDraft,
    resolveProposal,
    flushPendingBodySave,
    handleBodyChange,
    handleSendChatMessage,
    handleStopChat,
    handleRegenerateMessage,
    handleEditAndResendMessage,
    handleClearMessages,
    handleRegenerateProposalOnLatest,
    saveTitle,
    changeTemplate,
    exportFile,
    handleQuoteSelection,
    handleCompressToOnePage,
    handleInlineAskAction,
    handleSectionAction,
    handleExecuteJdChecklist,
    handleRevisionRestored,
  }
}
