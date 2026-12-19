import { UNNAMED_TITLE } from '@/lib/constants'
import { stripMd } from '@/lib/md-text'
import { parseResumeBody } from '@/lib/resume-sections'

const PLACEHOLDER_EXACT_TITLES = new Set([
  '',
  UNNAMED_TITLE,
  '新简历',
  '个人简历',
  '中文简历',
  '简历草稿',
])

const CONVERSATIONAL_PREFIX =
  /^(我想|我要|我是|请帮我|帮我|你好|麻烦|可以帮我|希望能|打算|准备)/

/**
 * Returns true if the resume title is still a default/placeholder or rough
 * truncated conversational prompt that should be auto-replaced on first draft.
 */
export function isPlaceholderResumeTitle(title: string): boolean {
  const trimmed = title.trim()
  if (PLACEHOLDER_EXACT_TITLES.has(trimmed)) return true
  if (trimmed.endsWith('…') && CONVERSATIONAL_PREFIX.test(trimmed)) return true
  return false
}

function cleanRoleCandidate(raw: string): string {
  return raw
    .replace(/[（(][^）)]*[）)]/g, '')
    .replace(/^(一名|一位|一个|做|从事|求职|应聘|投递|目标岗位[:：]?|岗位[:：]?)/, '')
    .replace(/(岗位|职位|方向)?(的)?(中文|英文)?简历.*$/, '')
    .replace(/[，。！？、,.;；:：!?\s]+$/g, '')
    .trim()
}

function extractRoleFromPrompt(text: string): string | null {
  const patterns = [
    /(?:目标岗位|应聘岗位|求职意向|投递岗位|目标职位)[是为：:\s]*([^\n，。！？,.;；]{2,24})/,
    /(?:应聘|求职|投递|面试)\s*([^\n，。！？,.;；]{2,22}?)(?:岗位|职位|方向|简历|[，。！？\s]|$)/,
    /(?:写|生成|创建|定制|优化|润色)一份\s*([^\n，。！？,.;；]{2,20}?)(?:岗位|职位)?(?:的)?(?:中文|英文)?简历/,
  ]
  for (const pattern of patterns) {
    const match = text.match(pattern)
    if (!match?.[1]) continue
    const candidate = cleanRoleCandidate(match[1])
    if (
      candidate.length >= 2 &&
      candidate.length <= 24 &&
      !/^(中文|英文|完整|专业|高匹配度|新|个人|我的|目标)$/.test(candidate)
    ) {
      return candidate
    }
  }
  return null
}

function extractNameFromPrompt(text: string): string | null {
  const match = text.match(
    /(?:我叫|姓名[是为：:\s]*|我是)([\u4e00-\u9fa5]{2,4})(?=[，。、\s,]|$)/,
  )
  if (!match?.[1]) return null
  const candidate = match[1]
  if (/^(一名|一位|一个|应届|学生|大三|大四|研一|研二|研三|前端|后端|全栈|产品|设计|运营|测试|算法)$/.test(candidate)) {
    return null
  }
  return candidate
}

/**
 * Derives a clean initial title from the user's opening prompt on the home page.
 * Avoids ugly hard-truncated conversational sentences by falling back to UNNAMED_TITLE
 * until the Agent produces a first draft and auto-names it as "姓名 - 目标岗位".
 */
export function deriveInitialTitleFromPrompt(text: string): string {
  const cleaned = text.replace(/\s+/g, ' ').trim()
  if (!cleaned) return UNNAMED_TITLE

  const name = extractNameFromPrompt(cleaned)
  const role = extractRoleFromPrompt(cleaned)

  if (name && role) {
    return formatResumeTitle(name, role)
  }
  if (role) {
    return `${role}简历`
  }
  if (name) {
    return `${name}的简历`
  }

  // If the user typed a short non-conversational label (e.g. "资深 Go 后端"), keep it
  if (cleaned.length <= 16 && !CONVERSATIONAL_PREFIX.test(cleaned) && !/[？?]/.test(cleaned)) {
    return cleaned
  }

  return UNNAMED_TITLE
}

export function formatResumeTitle(name?: string | null, role?: string | null): string {
  const cleanName = (name ?? '').trim()
  const cleanRole = (role ?? '').trim()
  if (cleanName && cleanRole) {
    const combined = `${cleanName} - ${cleanRole}`
    return combined.length > 48 ? combined.slice(0, 48).trim() : combined
  }
  if (cleanName) return `${cleanName}的简历`
  if (cleanRole) return `${cleanRole}简历`
  return UNNAMED_TITLE
}

function extractNameFromPreamble(preamble: string): string | null {
  const lines = preamble
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

  for (const line of lines.slice(0, 3)) {
    const headingMatch = line.match(/^#\s+(.+)$/)
    const raw = stripMd(headingMatch ? headingMatch[1] : line).trim()
    // Strip trailing role suffix like "张三 - 前端工程师" or "张三 | 前端"
    const firstPart = raw.split(/\s*[|｜/·\-—]\s*/)[0]?.trim() ?? ''
    if (
      firstPart.length >= 2 &&
      firstPart.length <= 20 &&
      !/[@\d]/.test(firstPart) &&
      !/^(个人简历|简历|求职意向|目标岗位|联系方式|姓名)$/.test(firstPart)
    ) {
      return firstPart
    }
  }
  return null
}

function extractRoleFromMarkdown(markdown: string): string | null {
  const parsed = parseResumeBody(markdown)

  // 1. Check preamble for explicit target role or "姓名 - 岗位"
  if (parsed.preamble) {
    const roleField = parsed.preamble.match(
      /(?:目标岗位|求职意向|应聘岗位|期望职位)[：:\s]*([^\n|｜·/]{2,26})/,
    )
    if (roleField?.[1]) {
      const cleaned = cleanRoleCandidate(stripMd(roleField[1]))
      if (cleaned.length >= 2) return cleaned
    }

    const firstLine = parsed.preamble.split('\n')[0] ?? ''
    const titleSplit = stripMd(firstLine).match(/^[^\-—|｜]{2,16}\s*[\-—|｜]\s*([^\-—|｜]{2,24})$/)
    if (titleSplit?.[1]) {
      const cleaned = cleanRoleCandidate(titleSplit[1])
      if (cleaned.length >= 2 && !/[@\d]/.test(cleaned)) return cleaned
    }
  }

  // 2. Fallback: latest role from first heading in 工作经历 (e.g. "### 公司 · 职位（时间）")
  const work = parsed.named['工作经历']
  if (work) {
    const firstEntry = work
      .split('\n')
      .map((line) => line.trim())
      .find((line) => line.startsWith('### ') || /^\*\*[^*]+\*\*/.test(line))
    if (firstEntry) {
      const stripped = stripMd(firstEntry.replace(/^###\s+/, ''))
        .replace(/[（(][^）)]*[）)]/g, '')
        .trim()
      const parts = stripped.split(/\s*[·|｜\-—/]\s*/).filter(Boolean)
      if (parts.length >= 2) {
        const candidate = cleanRoleCandidate(parts[1])
        if (candidate.length >= 2 && candidate.length <= 24) {
          return candidate
        }
      }
    }
  }

  return null
}

/**
 * Deterministic fallback to derive a clean "姓名 - 目标岗位" title from generated Markdown
 * when the model creates the first draft without explicitly calling updateResumeTitle.
 */
export function deriveResumeTitleFromBody(
  markdown: string,
  targetRoleHint?: string | null,
): string | null {
  if (!markdown.trim()) return null
  const parsed = parseResumeBody(markdown)
  const name = parsed.preamble ? extractNameFromPreamble(parsed.preamble) : null
  const role =
    (targetRoleHint?.trim() ? cleanRoleCandidate(targetRoleHint) : null) ||
    extractRoleFromMarkdown(markdown)

  if (!name && !role) return null
  const formatted = formatResumeTitle(name, role)
  return formatted === UNNAMED_TITLE ? null : formatted
}
