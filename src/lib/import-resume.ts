/**
 * 服务端多格式简历导入文本提取工具（支持 .md / .pdf / .docx / .txt 与纯文本粘贴）。
 * 仅用于服务端 Route Handler，禁止客户端组件导入。
 */
import mammoth from 'mammoth'
import { extractText } from 'unpdf'
import { UNNAMED_TITLE } from '@/lib/constants'

export const MAX_IMPORT_FILE_BYTES = 10 * 1024 * 1024 // 10MB
export const MAX_IMPORT_TEXT_CHARS = 30_000

export type ExtractedImportResult =
  | {
      ok: true
      kind: 'markdown' | 'raw-text'
      text: string
      title: string
      sourceLabel: string
    }
  | {
      ok: false
      error: string
      status?: number
    }

export function deriveTitleFromImportFilename(filename: string): string {
  const cleaned = filename
    .replace(/\.(md|markdown|pdf|docx|txt)$/i, '')
    .trim()
  return cleaned ? cleaned.slice(0, 48) : UNNAMED_TITLE
}

/**
 * 清洗 PDF / Word 提取出的不可见控制字符与多余空行，控制送入模型上下文的长度上限。
 */
export function cleanExtractedResumeText(raw: string): string {
  const normalized = raw
    .replace(/\u0000/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

  if (normalized.length > MAX_IMPORT_TEXT_CHARS) {
    return normalized.slice(0, MAX_IMPORT_TEXT_CHARS)
  }
  return normalized
}

export async function extractResumeFromFile(
  file: File,
): Promise<ExtractedImportResult> {
  if (file.size === 0) {
    return { ok: false, error: '上传的文件为空，请重新选择', status: 400 }
  }
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    return { ok: false, error: '文件大小不能超过 10MB', status: 400 }
  }

  const name = file.name || 'imported-resume'
  const lower = name.toLowerCase()
  const title = deriveTitleFromImportFilename(name)

  if (lower.endsWith('.doc')) {
    return {
      ok: false,
      error:
        '暂不支持旧版 .doc 二进制格式，请在 Word / WPS 中另存为 .docx 或 PDF 后再导入',
      status: 400,
    }
  }

  if (lower.endsWith('.md') || lower.endsWith('.markdown')) {
    const text = (await file.text()).replace(/\r\n/g, '\n')
    if (!text.trim()) {
      return { ok: false, error: 'Markdown 文件内容为空', status: 400 }
    }
    return {
      ok: true,
      kind: 'markdown',
      text,
      title,
      sourceLabel: name,
    }
  }

  if (lower.endsWith('.txt')) {
    const text = cleanExtractedResumeText(await file.text())
    if (text.length < 10) {
      return { ok: false, error: '文本文件内容过短，请检查后再导入', status: 400 }
    }
    return {
      ok: true,
      kind: 'raw-text',
      text,
      title,
      sourceLabel: name,
    }
  }

  if (lower.endsWith('.docx')) {
    try {
      const buffer = Buffer.from(await file.arrayBuffer())
      const { value } = await mammoth.extractRawText({ buffer })
      const text = cleanExtractedResumeText(value)
      if (text.length < 10) {
        return {
          ok: false,
          error:
            '未能从该 Word 文档中提取到有效文字，请确认文档非纯图片且为有效 .docx 文件',
          status: 400,
        }
      }
      return {
        ok: true,
        kind: 'raw-text',
        text,
        title,
        sourceLabel: name,
      }
    } catch {
      return {
        ok: false,
        error: '解析 Word (.docx) 文件失败，请确认文件未加密且未损坏',
        status: 400,
      }
    }
  }

  if (lower.endsWith('.pdf')) {
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      const { text: extracted } = await extractText(bytes, { mergePages: true })
      const text = cleanExtractedResumeText(
        Array.isArray(extracted) ? extracted.join('\n\n') : extracted,
      )
      if (text.length < 10) {
        return {
          ok: false,
          error:
            '未能从该 PDF 中提取到有效文字（可能是纯图片扫描件），建议转为 Word 或直接粘贴纯文本导入',
          status: 400,
        }
      }
      return {
        ok: true,
        kind: 'raw-text',
        text,
        title,
        sourceLabel: name,
      }
    } catch {
      return {
        ok: false,
        error: '解析 PDF 文件失败，请确认文件未加密或改用 Word / 粘贴纯文本导入',
        status: 400,
      }
    }
  }

  return {
    ok: false,
    error: '仅支持导入 PDF (.pdf)、Word (.docx)、Markdown (.md) 或纯文本 (.txt) 文件',
    status: 400,
  }
}

/**
 * 构造交给 Agent 清洗整理旧简历纯文本的首轮提示词。
 * 明确要求忠实保留事实、严禁编造，并直接调用 writeResumeBody + updateResumeTitle 输出规范 5 章节 Markdown。
 */
export function buildImportCleanupPrompt(
  extractedText: string,
  sourceLabel: string,
): string {
  return `我刚刚导入了一份旧简历的原始文本（来源：${sourceLabel}）。请你严格忠实于以下原始内容，严禁编造任何未出现的经历、公司、时间或业绩数字，将其清洗整理为符合规范的中文 5 章节 Markdown 简历（文首 + 个人总结 / 工作经历 / 教育经历 / 项目经历 / 技能）：
1. 直接调用 \`writeResumeBody\` 生成结构清晰、排版统一的完整 Markdown 初稿；
2. 同步调用 \`updateResumeTitle\` 将简历标题规范为「姓名 - 目标岗位」；
3. 回复中简要列出整理完成的结构，并指出 2~3 个最值得进一步量化或润色的建议。

以下为提取出的旧简历原始内容：
---
${extractedText}`
}
