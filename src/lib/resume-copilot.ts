/**
 * 简历双栏 Copilot 共享工具：统一管理章节悬浮指令、划词微调（Inline Ask）指令、
 * 引用消息的序列化/反序列化，以及从流式工具调用中合成实时预览正文。
 */
import type { UIMessage } from 'ai'
import { NAMED_SECTIONS } from '@/lib/constants'
import { OVERVIEW_REF_MARKER } from '@/lib/resume-overview'
import {
  PREAMBLE_TARGET,
  replaceSectionInMarkdown,
  replaceSnippetInMarkdown,
  type EditableSectionTarget,
} from '@/lib/resume-sections'
import type { SelectedResumeQuote } from '@/lib/types'

export type SectionCopilotActionId = 'diagnose' | 'star' | 'concise' | 'jd'

export type SectionCopilotAction = {
  id: SectionCopilotActionId
  label: string
  shortLabel: string
  mode: 'send' | 'prefill'
  buildInstruction: (sectionTitle: string) => string
}

export const SECTION_COPILOT_ACTIONS: readonly SectionCopilotAction[] = [
  {
    id: 'diagnose',
    label: 'AI 诊断',
    shortLabel: '诊断',
    mode: 'send',
    buildInstruction: (section) =>
      `请对以上「${section}」章节进行专业诊断：指出表达薄弱点、结构问题与缺少量化支撑的地方，并给出具体可落地的改写建议（先给诊断分析，不要直接改动正文）。`,
  },
  {
    id: 'star',
    label: 'STAR 法则强化',
    shortLabel: 'STAR',
    mode: 'send',
    buildInstruction: (section) =>
      `请用 STAR 法则重构并强化以上「${section}」章节，突出背景、个人行动与业务结果；严禁编造数据（需量化但缺少真实指标处用 [X]% 等占位符标出并追问我），并调用 updateSection 生成该章节的修改提案。`,
  },
  {
    id: 'concise',
    label: '精简内容',
    shortLabel: '精简',
    mode: 'send',
    buildInstruction: (section) =>
      `请精简以上「${section}」章节的冗余表述，保留核心事实与高价值亮点，使每条表述更紧凑有力，并调用 updateSection 生成该章节的修改提案。`,
  },
  {
    id: 'jd',
    label: '按 JD 改写',
    shortLabel: '按 JD',
    mode: 'prefill',
    buildInstruction: (section) =>
      `请结合以下目标岗位 JD 要求，针对性改写「${section}」章节并突出高匹配关键词：\n`,
  },
] as const

export type InlineAskActionId = 'verb' | 'quantify' | 'shorten'

export type InlineAskAction = {
  id: InlineAskActionId
  label: string
  instruction: string
}

export const INLINE_ASK_ACTIONS: readonly InlineAskAction[] = [
  {
    id: 'verb',
    label: '强化动词',
    instruction:
      '请强化以上引用片段的动词表达与专业度，替换“负责/参与/协助”等弱动词以突出个人主导贡献，严禁编造未提供的事实，并优先调用 replaceResumeSnippet 进行定点替换。',
  },
  {
    id: 'quantify',
    label: '量化成果',
    instruction:
      '请为以上引用片段补充成果导向与量化表达；如缺少真实业务指标，请用 [X]%、[N] 等占位符标出并在回复中追问我真实数据，优先调用 replaceResumeSnippet 定点替换。',
  },
  {
    id: 'shorten',
    label: '缩短篇幅',
    instruction:
      '请缩短并精简以上引用片段的篇幅，去除冗余修饰，保持核心技术与成果亮点清晰有力，优先调用 replaceResumeSnippet 定点替换。',
  },
] as const

export function composeMessageWithQuotes(
  quotes: SelectedResumeQuote[],
  instruction: string,
  includeOverview = false,
): string {
  const prefixBlocks: string[] = []
  if (includeOverview) {
    prefixBlocks.push(OVERVIEW_REF_MARKER)
  }
  for (const quote of quotes) {
    const lineRange =
      quote.startLine === quote.endLine
        ? `第 ${quote.startLine} 行`
        : `第 ${quote.startLine}-${quote.endLine} 行`
    prefixBlocks.push(
      `> 引用正文（${quote.section} · ${lineRange}）：\n\`\`\`markdown\n${quote.text}\n\`\`\``,
    )
  }
  if (prefixBlocks.length === 0) return instruction
  return `${prefixBlocks.join('\n\n')}\n\n${instruction}`
}

export type ParsedUserQuote = {
  header: string
  snippet: string
}

export function parseUserMessageQuotes(raw: string): {
  hasOverviewRef: boolean
  quotes: ParsedUserQuote[]
  quotePrefix: string
  body: string
} {
  let rest = raw
  let hasOverviewRef = false
  if (rest.startsWith(OVERVIEW_REF_MARKER)) {
    hasOverviewRef = true
    rest = rest.slice(OVERVIEW_REF_MARKER.length).replace(/^\n+/, '')
  }

  const pattern =
    /^> 引用正文（([^）]+)）：\n```markdown\n([\s\S]*?)\n```\n*/
  const quotes: ParsedUserQuote[] = []
  while (true) {
    const match = rest.match(pattern)
    if (!match) break
    quotes.push({ header: match[1], snippet: match[2] })
    rest = rest.slice(match[0].length)
  }
  const quotePrefix = raw.slice(0, raw.length - rest.length)
  return { hasOverviewRef, quotes, quotePrefix, body: rest.trim() }
}

export type StreamingDraftState = {
  body: string
  tool: 'writeResumeBody' | 'updateSection' | 'replaceResumeSnippet'
  targetSection?: string
  charCount: number
  summary?: string
}

const VALID_SECTION_TARGETS = new Set<string>([
  PREAMBLE_TARGET,
  ...NAMED_SECTIONS,
])

/**
 * 从当前正在生成的 assistant 消息的流式工具参数中提取草稿正文
 * （兼容 writeResumeBody / updateSection / replaceResumeSnippet），
 * 驱动右侧预览面板在整轮回复结束前即实时呈现改动效果。
 */
export function extractStreamingDraftPreview(
  messages: UIMessage[],
  workingBaseBody: string,
): StreamingDraftState | null {
  const last = messages.at(-1)
  if (!last || last.role !== 'assistant') return null

  let draftBody = workingBaseBody
  let latest: StreamingDraftState | null = null

  for (const part of last.parts) {
    const candidate = part as {
      type?: string
      state?: string
      input?: {
        markdown?: string
        section?: string
        content?: string
        oldText?: string
        newText?: string
        summary?: string
      }
    }

    if (
      candidate.state !== 'input-streaming' &&
      candidate.state !== 'input-available' &&
      candidate.state !== 'output-available'
    ) {
      continue
    }

    if (
      candidate.type === 'tool-writeResumeBody' &&
      typeof candidate.input?.markdown === 'string' &&
      candidate.input.markdown.trim().length > 0
    ) {
      draftBody = candidate.input.markdown
      latest = {
        body: draftBody,
        tool: 'writeResumeBody',
        charCount: candidate.input.markdown.length,
        summary: candidate.input.summary,
      }
      continue
    }

    if (
      candidate.type === 'tool-updateSection' &&
      typeof candidate.input?.section === 'string' &&
      VALID_SECTION_TARGETS.has(candidate.input.section) &&
      typeof candidate.input?.content === 'string' &&
      candidate.input.content.trim().length > 0
    ) {
      draftBody = replaceSectionInMarkdown(
        draftBody,
        candidate.input.section as EditableSectionTarget,
        candidate.input.content,
      )
      latest = {
        body: draftBody,
        tool: 'updateSection',
        targetSection: candidate.input.section,
        charCount: candidate.input.content.length,
        summary: candidate.input.summary,
      }
      continue
    }

    if (
      candidate.type === 'tool-replaceResumeSnippet' &&
      typeof candidate.input?.oldText === 'string' &&
      candidate.input.oldText.trim().length > 0 &&
      typeof candidate.input?.newText === 'string' &&
      candidate.input.newText.length > 0
    ) {
      const patched = replaceSnippetInMarkdown(
        draftBody,
        candidate.input.oldText,
        candidate.input.newText,
      )
      if (patched.ok) {
        draftBody = patched.body
        latest = {
          body: draftBody,
          tool: 'replaceResumeSnippet',
          charCount: candidate.input.newText.length,
          summary: candidate.input.summary,
        }
      }
    }
  }

  return latest
}
