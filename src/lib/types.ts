/**
 * 前后端共享的核心领域类型定义。
 * 覆盖简历列表/详情、Agent 工具卡片持久化结构、变更提案（Proposal）、
 * 多版本修订记录、引导式采访进度、模型配置与个人中心「简历概况」。
 */
import type { TemplateId } from '@/lib/constants'

export type ResumeListItem = {
  id: string
  title: string
  updatedAt: string
  hasBody: boolean
  hasTargetJd: boolean
  preview: string
}

export type JdOptimizationPriority = 'high' | 'medium' | 'low'

export type JdOptimizationItem = {
  id: string
  title: string
  detail: string
  section?: string
  priority: JdOptimizationPriority
}

export type JdExperienceAdvice = {
  experience: string
  relevance: 'high' | 'medium' | 'low'
  suggestion: string
}

export type ResumeJdDiagnosis = {
  id: string
  score: number
  summary: string
  roleTitle?: string
  matchedKeywords: string[]
  missingKeywords: string[]
  experienceAdvice: JdExperienceAdvice[]
  checklist: JdOptimizationItem[]
  jdSnapshot: string
  bodySnapshotLength: number
  analyzedAt: string
}

export type InterviewDimensionStatus = 'pending' | 'partial' | 'done' | 'skipped'

export type InterviewProgress = {
  targetRole?: string
  basics: InterviewDimensionStatus
  experience: InterviewDimensionStatus
  experienceDetail?: string
  education: InterviewDimensionStatus
  skills: InterviewDimensionStatus
  currentFocus?: string
}

export type PersistedResumeToolType =
  | 'tool-writeResumeBody'
  | 'tool-updateSection'
  | 'tool-replaceResumeSnippet'
  | 'tool-updateResumeTitle'
  | 'tool-readUserOverview'
  | 'tool-updateInterviewProgress'
  | 'tool-saveJdDiagnosis'

export type PersistedResumeToolPart = {
  type: PersistedResumeToolType
  toolCallId: string
  state: 'output-available' | 'output-error'
  input?: {
    section?: string
    summary?: string
    title?: string
    purpose?: string
    sections?: string[]
  }
  output?: {
    ok?: boolean
    error?: string
    unchanged?: boolean
    summary?: string
    hunkCount?: number
    addedLines?: number
    removedLines?: number
    title?: string
    proposalId?: string
    empty?: boolean
    filledSections?: string[]
    progress?: InterviewProgress
    diagnosis?: ResumeJdDiagnosis
  }
}

export type ResumeMessageMetadata = {
  toolParts?: PersistedResumeToolPart[]
  aborted?: boolean
}

export type ResumeMessage = {
  id: string
  role: 'user' | 'assistant'
  content: string
  toolParts?: PersistedResumeToolPart[] | null
  createdAt: string
}

export type SelectedResumeQuote = {
  id: string
  text: string
  startLine: number
  endLine: number
  section: string
}

export type ResumeProposalTool =
  | 'writeResumeBody'
  | 'updateSection'
  | 'replaceResumeSnippet'

export type ResumeProposalOp = {
  tool: ResumeProposalTool
  target?: string
  summary: string
}

export type ResumeProposal = {
  id: string
  baseBody: string
  proposedBody: string
  summary: string
  operations: ResumeProposalOp[]
  createdAt: string
}

export type ResumeRevisionSource = 'ai' | 'manual' | 'restore' | 'initial'

export type ResumeRevision = {
  id: string
  summary: string
  source: ResumeRevisionSource
  body: string
  charCount: number
  createdAt: string
}

export type ResumeDetail = {
  id: string
  title: string
  body: string
  targetJd: string
  jdDiagnosis: ResumeJdDiagnosis | null
  previousBody: string | null
  pendingProposal: ResumeProposal | null
  revisionCount: number
  lastTemplateId: TemplateId
  createdAt: string
  updatedAt: string
  messages: ResumeMessage[]
}

export type ModelConfigItem = {
  id: string
  label: string
  baseUrl: string
  modelName: string
  isDefault: boolean
  createdAt: string
  updatedAt: string
}

export type ModelConfigPublic = {
  configured: boolean
  activeId: string | null
  baseUrl: string
  modelName: string
  items: ModelConfigItem[]
}

export type ResumeOverviewBasics = {
  name: string
  phone: string
  email: string
  city: string
}

export type ResumeOverviewWorkItem = {
  id: string
  company: string
  title: string
  startDate: string
  endDate: string
  description: string
}

export type ResumeOverviewProjectItem = {
  id: string
  name: string
  role: string
  startDate: string
  endDate: string
  description: string
}

export type ResumeOverviewEducationItem = {
  id: string
  school: string
  degree: string
  major: string
  startDate: string
  endDate: string
}

export type ResumeOverview = {
  basics: ResumeOverviewBasics
  work: ResumeOverviewWorkItem[]
  projects: ResumeOverviewProjectItem[]
  education: ResumeOverviewEducationItem[]
  skills: string[]
  summary: string
}
