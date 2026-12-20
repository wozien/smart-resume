/**
 * 个人中心「简历概况」的数据校验、摘要统计与 Markdown 单向渲染工具。
 * 遵循 ADR-0006：概况仅作为用户级底稿，初始化简历时做一次性复制而非主档联动。
 */
import { z } from 'zod'
import type {
  ResumeOverview,
  ResumeOverviewEducationItem,
  ResumeOverviewProjectItem,
  ResumeOverviewWorkItem,
} from '@/lib/types'

export const EMPTY_OVERVIEW: ResumeOverview = {
  basics: { name: '', phone: '', email: '', city: '' },
  work: [],
  projects: [],
  education: [],
  skills: [],
  summary: '',
}

const trimmed = (max: number) =>
  z
    .string()
    .max(max)
    .transform((value) => value.trim())

const itemId = z
  .string()
  .max(80)
  .transform((value) => value.trim())
  .pipe(z.string().min(1))

const basicsSchema = z.object({
  name: trimmed(80),
  phone: trimmed(40),
  email: trimmed(120),
  city: trimmed(80),
})

const workItemSchema = z.object({
  id: itemId,
  company: trimmed(120),
  title: trimmed(120),
  startDate: trimmed(20),
  endDate: trimmed(20),
  description: trimmed(5000),
})

const projectItemSchema = z.object({
  id: itemId,
  name: trimmed(120),
  role: trimmed(120),
  startDate: trimmed(20),
  endDate: trimmed(20),
  description: trimmed(5000),
})

const educationItemSchema = z.object({
  id: itemId,
  school: trimmed(120),
  degree: trimmed(80),
  major: trimmed(120),
  startDate: trimmed(20),
  endDate: trimmed(20),
})

export const overviewSchema = z.object({
  basics: basicsSchema,
  work: z.array(workItemSchema).max(50),
  projects: z.array(projectItemSchema).max(50),
  education: z.array(educationItemSchema).max(30),
  skills: z
    .array(trimmed(40))
    .max(50)
    .transform((skills) => {
      const seen = new Set<string>()
      const next: string[] = []
      for (const skill of skills) {
        if (!skill || seen.has(skill)) continue
        seen.add(skill)
        next.push(skill)
      }
      return next
    }),
  summary: trimmed(4000),
})

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function asList(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function withId(value: unknown): string {
  const id = text(asRecord(value).id).trim()
  return id || crypto.randomUUID()
}

function coerceWork(value: unknown): ResumeOverviewWorkItem {
  const row = asRecord(value)
  return {
    id: withId(value),
    company: text(row.company),
    title: text(row.title),
    startDate: text(row.startDate),
    endDate: text(row.endDate),
    description: text(row.description),
  }
}

function coerceProject(value: unknown): ResumeOverviewProjectItem {
  const row = asRecord(value)
  return {
    id: withId(value),
    name: text(row.name),
    role: text(row.role),
    startDate: text(row.startDate),
    endDate: text(row.endDate),
    description: text(row.description),
  }
}

function coerceEducation(value: unknown): ResumeOverviewEducationItem {
  const row = asRecord(value)
  return {
    id: withId(value),
    school: text(row.school),
    degree: text(row.degree),
    major: text(row.major),
    startDate: text(row.startDate),
    endDate: text(row.endDate),
  }
}

export function normalizeOverview(input: unknown): ResumeOverview {
  // 对外部输入做容错归一化并截断超长列表，防止缺少 id 或字段类型异常导致 Zod 校验整包失败
  const row = asRecord(input)
  const basics = asRecord(row.basics)
  return {
    basics: {
      name: text(basics.name),
      phone: text(basics.phone),
      email: text(basics.email),
      city: text(basics.city),
    },
    work: asList(row.work).slice(0, 50).map(coerceWork),
    projects: asList(row.projects).slice(0, 50).map(coerceProject),
    education: asList(row.education).slice(0, 30).map(coerceEducation),
    skills: asList(row.skills).slice(0, 50).map((skill) => text(skill)),
    summary: text(row.summary),
  }
}

export function parseOverview(input: unknown) {
  return overviewSchema.safeParse(normalizeOverview(input))
}

export function newWorkItem(): ResumeOverviewWorkItem {
  return {
    id: crypto.randomUUID(),
    company: '',
    title: '',
    startDate: '',
    endDate: '',
    description: '',
  }
}

export function newProjectItem(): ResumeOverviewProjectItem {
  return {
    id: crypto.randomUUID(),
    name: '',
    role: '',
    startDate: '',
    endDate: '',
    description: '',
  }
}

export function newEducationItem(): ResumeOverviewEducationItem {
  return {
    id: crypto.randomUUID(),
    school: '',
    degree: '',
    major: '',
    startDate: '',
    endDate: '',
  }
}

export const OVERVIEW_SECTION_KEYS = [
  'basics',
  'summary',
  'work',
  'projects',
  'education',
  'skills',
] as const

export type OverviewSectionKey = (typeof OVERVIEW_SECTION_KEYS)[number]

export const OVERVIEW_SECTION_LABELS: Record<OverviewSectionKey, string> = {
  basics: '基本信息',
  summary: '个人总结',
  work: '工作经历',
  projects: '项目经历',
  education: '教育经历',
  skills: '技能',
}

export const OVERVIEW_REF_MARKER = '> 引用素材：个人中心「简历概况」'

export type OverviewSummary = {
  hasContent: boolean
  hasBasics: boolean
  hasSummary: boolean
  workCount: number
  projectCount: number
  educationCount: number
  skillCount: number
  filledSections: string[]
  brief: string
}

function isNonEmptyWork(item: ResumeOverviewWorkItem): boolean {
  return Boolean(
    item.company.trim() ||
      item.title.trim() ||
      item.startDate.trim() ||
      item.endDate.trim() ||
      item.description.trim(),
  )
}

function isNonEmptyProject(item: ResumeOverviewProjectItem): boolean {
  return Boolean(
    item.name.trim() ||
      item.role.trim() ||
      item.startDate.trim() ||
      item.endDate.trim() ||
      item.description.trim(),
  )
}

function isNonEmptyEducation(item: ResumeOverviewEducationItem): boolean {
  return Boolean(
    item.school.trim() ||
      item.degree.trim() ||
      item.major.trim() ||
      item.startDate.trim() ||
      item.endDate.trim(),
  )
}

export function summarizeOverview(overview: ResumeOverview): OverviewSummary {
  const hasBasics = Boolean(
    overview.basics.name.trim() ||
      overview.basics.phone.trim() ||
      overview.basics.email.trim() ||
      overview.basics.city.trim(),
  )
  const hasSummary = overview.summary.trim().length > 0
  const workCount = overview.work.filter(isNonEmptyWork).length
  const projectCount = overview.projects.filter(isNonEmptyProject).length
  const educationCount = overview.education.filter(isNonEmptyEducation).length
  const skillCount = overview.skills.filter((s) => s.trim().length > 0).length

  const filledSections: string[] = []
  const briefParts: string[] = []

  if (hasBasics) {
    filledSections.push(OVERVIEW_SECTION_LABELS.basics)
    briefParts.push('基本信息')
  }
  if (workCount > 0) {
    filledSections.push(OVERVIEW_SECTION_LABELS.work)
    briefParts.push(`${workCount} 段工作`)
  }
  if (projectCount > 0) {
    filledSections.push(OVERVIEW_SECTION_LABELS.projects)
    briefParts.push(`${projectCount} 个项目`)
  }
  if (educationCount > 0) {
    filledSections.push(OVERVIEW_SECTION_LABELS.education)
    briefParts.push(`${educationCount} 段教育`)
  }
  if (skillCount > 0) {
    filledSections.push(OVERVIEW_SECTION_LABELS.skills)
    briefParts.push(`${skillCount} 项技能`)
  }
  if (hasSummary) {
    filledSections.push(OVERVIEW_SECTION_LABELS.summary)
    briefParts.push('个人总结')
  }

  return {
    hasContent: filledSections.length > 0,
    hasBasics,
    hasSummary,
    workCount,
    projectCount,
    educationCount,
    skillCount,
    filledSections,
    brief: briefParts.join(' · '),
  }
}

export function hasOverviewContent(overview: ResumeOverview): boolean {
  return summarizeOverview(overview).hasContent
}

export function deriveTitleFromOverview(overview: ResumeOverview): string {
  const name = overview.basics.name.trim()
  const primaryRole =
    overview.work.map((item) => item.title.trim()).find(Boolean) ??
    overview.projects.map((item) => item.role.trim()).find(Boolean) ??
    ''

  if (name && primaryRole) {
    const combined = `${name} - ${primaryRole}`
    return combined.length > 40 ? combined.slice(0, 40) : combined
  }
  if (name) return `${name}的简历`
  if (primaryRole) return `${primaryRole}简历`
  return '个人简历（源自概况）'
}

function formatDateRange(startDate: string, endDate: string): string {
  const start = startDate.trim()
  const end = endDate.trim()
  if (start && end) return `${start} - ${end}`
  if (start) return `${start} - 至今`
  if (end) return `至 ${end}`
  return ''
}

function formatDescriptionBullets(raw: string): string {
  const lines = raw
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

  if (lines.length === 0) return ''

  return lines
    .map((line) => {
      if (/^[-*+]\s+/.test(line) || /^\d+\.\s+/.test(line)) {
        return line
      }
      if (/^[•·▪]\s*/.test(line)) {
        return `- ${line.replace(/^[•·▪]\s*/, '')}`
      }
      return `- ${line}`
    })
    .join('\n')
}

/**
 * 将用户结构化「简历概况」一次性渲染为符合 NAMED_SECTIONS 约定的标准 Markdown
 * （对应 ADR-0001 / ADR-0003 / ADR-0006，仅做复制不产生主档投影）。
 */
export function renderOverviewToMarkdown(overview: ResumeOverview): string {
  const blocks: string[] = []

  // 文首：姓名与联系方式（不加 ## 标题）
  const preambleLines: string[] = []
  const name = overview.basics.name.trim()
  if (name) {
    preambleLines.push(`# ${name}`)
  }
  const contacts = [
    overview.basics.phone.trim(),
    overview.basics.email.trim(),
    overview.basics.city.trim(),
  ].filter(Boolean)
  if (contacts.length > 0) {
    preambleLines.push(contacts.join(' · '))
  }
  if (preambleLines.length > 0) {
    blocks.push(preambleLines.join('\n'))
  }

  // ## 个人总结
  const summary = overview.summary.trim()
  if (summary) {
    blocks.push(`## 个人总结\n${summary}`)
  }

  // ## 工作经历
  const workItems = overview.work.filter(isNonEmptyWork)
  if (workItems.length > 0) {
    const entries = workItems.map((item) => {
      const header = [item.company.trim(), item.title.trim()]
        .filter(Boolean)
        .join(' · ')
      const range = formatDateRange(item.startDate, item.endDate)
      const titleLine = header
        ? `### ${header}${range ? `（${range}）` : ''}`
        : `### 工作经历${range ? `（${range}）` : ''}`
      const desc = formatDescriptionBullets(item.description)
      return desc ? `${titleLine}\n${desc}` : titleLine
    })
    blocks.push(`## 工作经历\n${entries.join('\n\n')}`)
  }

  // ## 教育经历
  const eduItems = overview.education.filter(isNonEmptyEducation)
  if (eduItems.length > 0) {
    const entries = eduItems.map((item) => {
      const school = item.school.trim()
      const parts = [
        school ? `**${school}**` : '',
        item.degree.trim(),
        item.major.trim(),
      ].filter(Boolean)
      const range = formatDateRange(item.startDate, item.endDate)
      if (parts.length > 0) {
        return `- ${parts.join(' · ')}${range ? `（${range}）` : ''}`
      }
      return `- ${range}`
    })
    blocks.push(`## 教育经历\n${entries.join('\n')}`)
  }

  // ## 项目经历
  const projectItems = overview.projects.filter(isNonEmptyProject)
  if (projectItems.length > 0) {
    const entries = projectItems.map((item) => {
      const header = [item.name.trim(), item.role.trim()]
        .filter(Boolean)
        .join(' · ')
      const range = formatDateRange(item.startDate, item.endDate)
      const titleLine = header
        ? `### ${header}${range ? `（${range}）` : ''}`
        : `### 项目经历${range ? `（${range}）` : ''}`
      const desc = formatDescriptionBullets(item.description)
      return desc ? `${titleLine}\n${desc}` : titleLine
    })
    blocks.push(`## 项目经历\n${entries.join('\n\n')}`)
  }

  // ## 技能
  const skills = overview.skills.map((s) => s.trim()).filter(Boolean)
  if (skills.length > 0) {
    blocks.push(`## 技能\n${skills.join('、')}`)
  }

  return blocks.join('\n\n')
}

/**
 * 按模块名筛选「简历概况」中非空条目，供 Agent 工具 `readUserOverview` 按需返回以节省上下文。
 */
export function pickOverviewSections(
  overview: ResumeOverview,
  requestedSections?: readonly string[],
) {
  const wantsAll =
    !requestedSections ||
    requestedSections.length === 0 ||
    requestedSections.includes('all')
  const wanted = new Set<string>(
    wantsAll ? OVERVIEW_SECTION_KEYS : requestedSections,
  )

  const selected: Partial<ResumeOverview> = {}
  const includedLabels: string[] = []

  if (wanted.has('basics')) {
    const { name, phone, email, city } = overview.basics
    if (name.trim() || phone.trim() || email.trim() || city.trim()) {
      selected.basics = {
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        city: city.trim(),
      }
      includedLabels.push(OVERVIEW_SECTION_LABELS.basics)
    }
  }

  if (wanted.has('summary') && overview.summary.trim()) {
    selected.summary = overview.summary.trim()
    includedLabels.push(OVERVIEW_SECTION_LABELS.summary)
  }

  if (wanted.has('work')) {
    const work = overview.work.filter(isNonEmptyWork)
    if (work.length > 0) {
      selected.work = work
      includedLabels.push(`${OVERVIEW_SECTION_LABELS.work}(${work.length})`)
    }
  }

  if (wanted.has('projects')) {
    const projects = overview.projects.filter(isNonEmptyProject)
    if (projects.length > 0) {
      selected.projects = projects
      includedLabels.push(`${OVERVIEW_SECTION_LABELS.projects}(${projects.length})`)
    }
  }

  if (wanted.has('education')) {
    const education = overview.education.filter(isNonEmptyEducation)
    if (education.length > 0) {
      selected.education = education
      includedLabels.push(
        `${OVERVIEW_SECTION_LABELS.education}(${education.length})`,
      )
    }
  }

  if (wanted.has('skills')) {
    const skills = overview.skills.map((s) => s.trim()).filter(Boolean)
    if (skills.length > 0) {
      selected.skills = skills
      includedLabels.push(`${OVERVIEW_SECTION_LABELS.skills}(${skills.length})`)
    }
  }

  return { selected, includedLabels }
}
