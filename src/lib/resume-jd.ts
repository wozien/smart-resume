/**
 * 目标岗位 JD 靶向定制领域工具：
 * 涵盖 JD 诊断输出校验与标准化、宽松 JSON 提取（兼容不同 OpenAI 兼容模型）、
 * 诊断时效性判定、勾选优化清单的一键改写指令构造以及复制简历的默认标题推导。
 */
import { z } from 'zod'
import { UNNAMED_TITLE } from '@/lib/constants'
import type {
  JdExperienceAdvice,
  JdOptimizationItem,
  JdOptimizationPriority,
  ResumeJdDiagnosis,
} from '@/lib/types'

export const MAX_TARGET_JD_LENGTH = 15000
export const MIN_TARGET_JD_LENGTH = 10

const PRIORITY_VALUES = ['high', 'medium', 'low'] as const

export const jdDiagnosisModelSchema = z.object({
  score: z.coerce.number().min(0).max(100),
  roleTitle: z.string().max(60).optional(),
  summary: z.string().min(1).max(300),
  matchedKeywords: z.array(z.string().max(48)).max(24).default([]),
  missingKeywords: z.array(z.string().max(48)).max(24).default([]),
  experienceAdvice: z
    .array(
      z.object({
        experience: z.string().min(1).max(80),
        relevance: z.enum(PRIORITY_VALUES),
        suggestion: z.string().min(1).max(240),
      }),
    )
    .max(8)
    .default([]),
  checklist: z
    .array(
      z.object({
        id: z.string().max(40).optional(),
        title: z.string().min(1).max(80),
        detail: z.string().min(1).max(240),
        section: z.string().max(24).optional(),
        priority: z.enum(PRIORITY_VALUES).default('medium'),
      }),
    )
    .min(1)
    .max(10),
})

export type JdDiagnosisModelInput = z.infer<typeof jdDiagnosisModelSchema>

/**
 * 归一化 JD 文本并计算轻量指纹，用于判断上次诊断后 JD 是否发生实质修改。
 */
export function buildJdSnapshot(jd: string): string {
  const normalized = jd.replace(/\s+/g, ' ').trim()
  // 使用简单的 32-bit FNV-1a 哈希与长度组合，避免在前端引入加密依赖
  let hash = 2166136261
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return `${normalized.length}:${(hash >>> 0).toString(36)}`
}

export function isJdDiagnosisStale(
  diagnosis: ResumeJdDiagnosis | null,
  targetJd: string,
  body: string,
): { jdChanged: boolean; bodyChanged: boolean } {
  if (!diagnosis) return { jdChanged: false, bodyChanged: false }
  const currentSnapshot = buildJdSnapshot(targetJd)
  const jdChanged = diagnosis.jdSnapshot !== currentSnapshot
  // 正文字数变化超过 40 字视为正文有实质更新，提示可重新诊断
  const bodyChanged =
    Math.abs(body.trim().length - diagnosis.bodySnapshotLength) >= 40
  return { jdChanged, bodyChanged }
}

function dedupeKeywords(items: string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const raw of items) {
    const cleaned = raw.trim()
    if (!cleaned) continue
    const key = cleaned.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(cleaned)
  }
  return result
}

const PRIORITY_WEIGHT: Record<JdOptimizationPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
}

/**
 * 将模型产出的诊断数据清洗并标准化为可持久化的 ResumeJdDiagnosis。
 */
export function normalizeJdDiagnosis(
  input: JdDiagnosisModelInput,
  context: {
    targetJd: string
    body: string
    id?: string
    analyzedAt?: string
  },
): ResumeJdDiagnosis {
  const score = Math.max(0, Math.min(100, Math.round(input.score)))
  const matchedKeywords = dedupeKeywords(input.matchedKeywords).slice(0, 18)
  const missingKeywords = dedupeKeywords(input.missingKeywords).slice(0, 18)

  const experienceAdvice: JdExperienceAdvice[] = input.experienceAdvice
    .map((item) => ({
      experience: item.experience.trim(),
      relevance: item.relevance,
      suggestion: item.suggestion.trim(),
    }))
    .filter((item) => item.experience && item.suggestion)
    .slice(0, 6)

  const checklist: JdOptimizationItem[] = input.checklist
    .map((item, index) => ({
      id: item.id?.trim() || `opt-${index + 1}`,
      title: item.title.trim(),
      detail: item.detail.trim(),
      section: item.section?.trim() || undefined,
      priority: item.priority,
    }))
    .filter((item) => item.title && item.detail)
    .sort((a, b) => PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority])
    .slice(0, 8)

  return {
    id: context.id || crypto.randomUUID(),
    score,
    roleTitle: input.roleTitle?.trim() || undefined,
    summary: input.summary.trim(),
    matchedKeywords,
    missingKeywords,
    experienceAdvice,
    checklist,
    jdSnapshot: buildJdSnapshot(context.targetJd),
    bodySnapshotLength: context.body.trim().length,
    analyzedAt: context.analyzedAt || new Date().toISOString(),
  }
}

/**
 * 构造独立 JD 匹配度诊断接口的提示词（要求返回严格 JSON）。
 */
export function buildJdDiagnosisPrompt(targetJd: string, body: string): {
  system: string
  prompt: string
} {
  const system = `你是一位资深招聘专家与简历 ATS 匹配顾问。你的任务是对照「目标岗位 JD」与「当前简历正文」，产出客观、精准、可落地的中文匹配度诊断报告。

### 严格约束
1. **客观真实**：严格基于简历正文已有事实评估匹配度，严禁臆测简历中未写出的经历或技术栈。
2. **关键词精准**：\`matchedKeywords\` 只列简历正文已明确体现且与 JD 相关的核心技能/领域词；\`missingKeywords\` 列 JD 明确要求或高频强调、但当前简历缺失或体现不足的关键技能/业务词（每项控制在 2~16 字的短词）。
3. **经历相关性建议**：针对简历中已有的工作或项目经历，判断与该 JD 的相关性（\`high\` / \`medium\` / \`low\`），给出排序前置、重点扩写或篇幅弱化建议。
4. **可执行优化清单（checklist）**：给出 3~6 条最值得立即执行的定向优化项（例如：前置 A 项目、弱化 B 经历、重写个人总结对齐核心诉求、在技能栏补充实际掌握的关键词等）。对于缺失技能，提示“若实际具备则补充或用占位符核实”，严禁鼓励编造。
5. **输出格式**：**只输出一个合法 JSON 对象**，不要包含任何 Markdown 说明文字，结构如下：
{
  "score": 0到100的整数,
  "roleTitle": "从JD提取的目标岗位名（可选）",
  "summary": "一句简洁精准的总体匹配评价与核心提升方向（60字以内）",
  "matchedKeywords": ["关键词1", "关键词2"],
  "missingKeywords": ["缺失词1", "缺失词2"],
  "experienceAdvice": [
    { "experience": "公司或项目名", "relevance": "high|medium|low", "suggestion": "具体排序或改写建议" }
  ],
  "checklist": [
    { "id": "opt-1", "title": "简短行动标题", "detail": "具体改写方式与目标", "section": "个人总结|工作经历|项目经历|教育经历|技能|文首", "priority": "high|medium|low" }
  ]
}`

  const prompt = `### 目标岗位 JD
${targetJd.trim()}

---

### 当前简历正文（Markdown）
${body.trim()}

请按约定 JSON 格式输出 JD 匹配度诊断结果。`

  return { system, prompt }
}

/**
 * 从模型纯文本回复中稳健提取并校验 JSON 对象，兼容代码块包裹及首尾说明文本。
 */
export function parseJdDiagnosisJson(raw: string):
  | { ok: true; data: JdDiagnosisModelInput }
  | { ok: false; error: string } {
  const trimmed = raw.trim()
  if (!trimmed) {
    return { ok: false, error: '模型返回为空，请重试' }
  }

  const candidates: string[] = [trimmed]
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fenced?.[1]) {
    candidates.unshift(fenced[1].trim())
  }
  const firstBrace = trimmed.indexOf('{')
  const lastBrace = trimmed.lastIndexOf('}')
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(trimmed.slice(firstBrace, lastBrace + 1))
  }

  let parsedJson: unknown = null
  let jsonOk = false
  for (const candidate of candidates) {
    try {
      parsedJson = JSON.parse(candidate)
      jsonOk = true
      break
    } catch {
      // try next candidate
    }
  }

  if (!jsonOk || typeof parsedJson !== 'object' || parsedJson === null) {
    return { ok: false, error: '模型未返回有效 JSON 格式，请重试诊断' }
  }

  const validated = jdDiagnosisModelSchema.safeParse(parsedJson)
  if (!validated.success) {
    return { ok: false, error: '诊断结果结构不完整，请重试诊断' }
  }

  return { ok: true, data: validated.data }
}

/**
 * 将用户在 JD 匹配度诊断卡片中勾选的优化项组装为清晰的 Agent 改写指令。
 */
export function buildJdChecklistRewritePrompt(
  selectedItems: JdOptimizationItem[],
  diagnosis: ResumeJdDiagnosis,
): string {
  const roleLabel = diagnosis.roleTitle ? `「${diagnosis.roleTitle}」` : '目标岗位'
  const lines = selectedItems.map((item, idx) => {
    const sectionTag = item.section ? `【${item.section}】` : ''
    return `${idx + 1}. ${sectionTag}${item.title}：${item.detail}`
  })

  return `请结合本简历已绑定的${roleLabel}目标 JD，帮我按以下已勾选的 ${selectedItems.length} 项优化清单定向改写简历，并调用最合适的正文工具生成 Diff 变更提案供我审核：

${lines.join('\n')}

要求：
- 严格遵守防编造铁律：不要虚构我未提供的工作经历、项目或业绩指标；若涉及缺失技能或需补充量化指标，请用 [占位符] 标出并在回复中向我核实确认；
- 保持 5 章节标准 Markdown 结构与 STAR 表达，不要误删未涉及的有效经历。`
}

/**
 * 生成不重名的简历副本标题（如「张三 - 前端 - 副本」或「张三 - 前端 - 副本 2」）。
 */
export function deriveDuplicateTitle(
  sourceTitle: string,
  existingTitles: string[],
): string {
  const base = (sourceTitle.trim() || UNNAMED_TITLE).replace(
    /\s*-\s*副本(?:\s*\d+)?$/,
    '',
  )
  const existingSet = new Set(existingTitles.map((item) => item.trim()))
  const firstCandidate = `${base} - 副本`
  if (!existingSet.has(firstCandidate)) {
    return firstCandidate.slice(0, 60)
  }
  for (let index = 2; index <= 99; index += 1) {
    const candidate = `${base} - 副本 ${index}`
    if (!existingSet.has(candidate)) {
      return candidate.slice(0, 60)
    }
  }
  return `${base} - 副本 ${Date.now().toString().slice(-4)}`.slice(0, 60)
}
