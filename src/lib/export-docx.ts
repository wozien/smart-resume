/**
 * 服务端 Word（.docx）简历导出器。
 * 将 Markdown 解析为文首、约定章节与未识别扩展章节后生成 Word Buffer。
 * 注意：当前版本尚未对双栏模板做分栏表格布局。
 */
import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from 'docx'
import { NAMED_SECTIONS, type TemplateId } from '@/lib/constants'
import { isListBlock, listItems, splitBlocks, stripMd } from '@/lib/md-text'
import { parseResumeBody } from '@/lib/resume-sections'

function runs(text: string, extra?: { bold?: boolean; size?: number }) {
  const size = extra?.size ?? 22
  // docx 的 TextRun 不自动识别 \n，需拆成带显式 break 的多个 TextRun
  const parts = stripMd(text).split('\n')
  return parts.flatMap((part, index) => {
    const run = new TextRun({ text: part, bold: extra?.bold, size, font: 'Microsoft YaHei' })
    if (index === 0) return [run]
    return [new TextRun({ break: 1 }), run]
  })
}

function paragraphFromBlock(block: string) {
  if (isListBlock(block)) {
    return listItems(block).map(
      (item) =>
        new Paragraph({
          children: runs(`• ${item}`),
          spacing: { after: 80 },
        }),
    )
  }
  return [
    new Paragraph({
      children: runs(block),
      spacing: { after: 160 },
    }),
  ]
}

function heading(title: string) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    children: [new TextRun({ text: title, bold: true, size: 28, font: 'Microsoft YaHei' })],
    spacing: { before: 240, after: 120 },
  })
}

function sectionBlocks(title: string, content: string | undefined) {
  if (!content?.trim()) return []
  return [heading(title), ...splitBlocks(content).flatMap(paragraphFromBlock)]
}

export async function buildDocx(body: string, _templateId: TemplateId) {
  const parsed = parseResumeBody(body)
  const children: Paragraph[] = []

  if (parsed.preamble) {
    const lines = parsed.preamble.split('\n').map((line) => line.trim()).filter(Boolean)
    lines.forEach((line, index) => {
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: runs(line, { bold: index === 0, size: index === 0 ? 36 : 20 }),
          spacing: { after: index === 0 ? 80 : 40 },
        }),
      )
    })
  }

  // 优先按约定章节顺序输出，未识别的自定义章节追加在末尾以防内容丢失
  for (const name of NAMED_SECTIONS) {
    children.push(...sectionBlocks(name, parsed.named[name]))
  }
  for (const extra of parsed.unrecognized) {
    children.push(...sectionBlocks(extra.title, extra.body))
  }

  const doc = new Document({
    sections: [{ children }],
  })
  return Packer.toBuffer(doc)
}
