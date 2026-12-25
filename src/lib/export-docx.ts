/**
 * 服务端 Word（.docx）简历导出器。
 * 接收前端预览一致的样式配置（主题色、字体、字号、行高、字间距、章节间距），
 * 完整保留加粗、斜体、行内代码、可点击超链接，并为双栏模板生成无边框双栏表格布局。
 */
import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  UnderlineType,
  WidthType,
  type ParagraphChild,
} from 'docx'
import { NAMED_SECTIONS, type TemplateId } from '@/lib/constants'
import { parseInlineMarkdown, parseMarkdownBlocks } from '@/lib/md-text'
import { parseResumeBody } from '@/lib/resume-sections'
import {
  PREVIEW_LETTER_SPACINGS,
  PREVIEW_SECTION_GAPS,
  RESUME_ACCENT_PALETTES,
  normalizePreviewStyle,
  type PreviewFontFamily,
  type PreviewStyleConfig,
} from '@/lib/resume-style'

const NO_BORDER = {
  style: BorderStyle.NONE,
  size: 0,
  color: 'FFFFFF',
} as const

function resolveDocxFont(family: PreviewFontFamily): {
  ascii: string
  eastAsia: string
} {
  if (family === 'serif') {
    return { ascii: 'Georgia', eastAsia: 'SimSun' }
  }
  if (family === 'mono') {
    return { ascii: 'Consolas', eastAsia: 'Microsoft YaHei' }
  }
  return { ascii: 'Inter', eastAsia: 'Microsoft YaHei' }
}

export async function buildDocx(
  body: string,
  templateId: TemplateId,
  rawStyle?: Partial<PreviewStyleConfig>,
) {
  const style = normalizePreviewStyle(rawStyle)
  const parsed = parseResumeBody(body)

  const accentHex = RESUME_ACCENT_PALETTES[style.accentTheme].primary.replace(
    /^#/,
    '',
  )
  const inkHex = '14152B'
  const mutedHex = '565A78'
  const borderHex = 'E7E9F3'
  const font = resolveDocxFont(style.previewFontFamily)

  // docx 字号单位为半磅（half-point），13px 约对应 10pt = 20 half-points
  const bodySizeHp = Math.round(style.previewFontSize * 0.78 * 2)
  const subheadingSizeHp = bodySizeHp + 2
  const sectionHeadingSizeHp = bodySizeHp + 4
  const nameSizeHp = Math.round(bodySizeHp * 1.8)
  // Word 行距单位 240 = 1.0 倍行高
  const lineSpacing = Math.round(style.previewLineHeight * 240)
  // 字间距单位 twips（1pt = 20 twips）
  const charSpacingTwips = Math.round(
    PREVIEW_LETTER_SPACINGS[style.previewLetterSpacing].em *
      style.previewFontSize *
      14,
  )
  const sectionBeforeTwips = Math.round(
    PREVIEW_SECTION_GAPS[style.previewSectionGap].px * 13,
  )

  const makeRichRuns = (
    text: string,
    opts?: {
      bold?: boolean
      size?: number
      color?: string
    },
  ): ParagraphChild[] => {
    const size = opts?.size ?? bodySizeHp
    const color = opts?.color ?? inkHex
    const lines = text.replace(/\r\n/g, '\n').split('\n')
    const result: ParagraphChild[] = []

    lines.forEach((line, lineIdx) => {
      if (lineIdx > 0) {
        result.push(new TextRun({ break: 1 }))
      }
      const tokens = parseInlineMarkdown(
        line,
        opts?.bold ? { bold: true } : undefined,
      )
      for (const token of tokens) {
        const run = new TextRun({
          text: token.text,
          bold: Boolean(token.bold || opts?.bold),
          italics: Boolean(token.italic),
          size,
          font: token.code
            ? { ascii: 'Consolas', eastAsia: font.eastAsia }
            : font,
          color: token.href ? accentHex : token.italic ? mutedHex : color,
          characterSpacing: charSpacingTwips > 0 ? charSpacingTwips : undefined,
          underline: token.href ? { type: UnderlineType.SINGLE } : undefined,
          shading: token.code
            ? { type: ShadingType.SOLID, color: 'F6F7FB', fill: 'F6F7FB' }
            : undefined,
        })

        if (token.href) {
          result.push(
            new ExternalHyperlink({
              link: token.href,
              children: [run],
            }),
          )
        } else {
          result.push(run)
        }
      }
    })

    return result
  }

  const buildPreambleParagraphs = (): Paragraph[] => {
    if (!parsed.preamble) return []
    const lines = parsed.preamble
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)

    return lines.map((rawLine, index) => {
      const headingMatch = rawLine.match(/^#{1,3}\s+(.+)$/)
      const cleanLine = headingMatch ? headingMatch[1].trim() : rawLine
      const isName = index === 0
      const isLast = index === lines.length - 1
      return new Paragraph({
        alignment: AlignmentType.CENTER,
        children: makeRichRuns(cleanLine, {
          bold: isName,
          size: isName ? nameSizeHp : Math.max(18, bodySizeHp - 2),
          color: isName ? inkHex : mutedHex,
        }),
        spacing: {
          after: isLast ? 180 : 60,
          line: Math.round(lineSpacing * 0.9),
        },
        border: isLast
          ? {
              bottom: {
                style: BorderStyle.SINGLE,
                size: 4,
                color: borderHex,
                space: 6,
              },
            }
          : undefined,
      })
    })
  }

  const buildSectionParagraphs = (
    title: string,
    content: string | undefined,
    isFirst = false,
  ): Paragraph[] => {
    if (!content?.trim()) return []
    const paragraphs: Paragraph[] = [
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        children: [
          new TextRun({
            text: title,
            bold: true,
            size: sectionHeadingSizeHp,
            font,
            color: accentHex,
            characterSpacing:
              charSpacingTwips > 0 ? charSpacingTwips : undefined,
          }),
        ],
        spacing: {
          before: isFirst ? 60 : sectionBeforeTwips,
          after: 100,
        },
        border: {
          bottom: {
            style: BorderStyle.SINGLE,
            size: 6,
            color: borderHex,
            space: 4,
          },
        },
      }),
    ]

    for (const block of parseMarkdownBlocks(content)) {
      if (block.type === 'heading') {
        paragraphs.push(
          new Paragraph({
            children: makeRichRuns(block.text, {
              bold: true,
              size: subheadingSizeHp,
              color: inkHex,
            }),
            spacing: { before: 80, after: 50, line: lineSpacing },
          }),
        )
      } else if (block.type === 'list') {
        for (const item of block.items) {
          paragraphs.push(
            new Paragraph({
              children: [
                new TextRun({
                  text: '•  ',
                  bold: true,
                  size: bodySizeHp,
                  font,
                  color: accentHex,
                }),
                ...makeRichRuns(item),
              ],
              indent: { left: 260, hanging: 180 },
              spacing: { after: 60, line: lineSpacing },
            }),
          )
        }
      } else {
        paragraphs.push(
          new Paragraph({
            children: makeRichRuns(block.text),
            spacing: { after: 100, line: lineSpacing },
          }),
        )
      }
    }

    return paragraphs
  }

  const children: (Paragraph | Table)[] = []

  if (templateId === 'double') {
    // 双栏模板：使用无外框双栏表格（左 72% 主栏 + 右 28% 技能侧栏），与网页预览结构一致
    const mainOrder = ['个人总结', '工作经历', '教育经历', '项目经历'] as const
    const mainChildren: Paragraph[] = [...buildPreambleParagraphs()]

    for (const name of mainOrder) {
      mainChildren.push(
        ...buildSectionParagraphs(name, parsed.named[name], false),
      )
    }
    for (const extra of parsed.unrecognized) {
      mainChildren.push(...buildSectionParagraphs(extra.title, extra.body, false))
    }
    if (mainChildren.length === 0) {
      mainChildren.push(new Paragraph({ text: '' }))
    }

    const sidebarChildren: Paragraph[] = buildSectionParagraphs(
      '技能',
      parsed.named['技能'],
      true,
    )
    if (sidebarChildren.length === 0) {
      sidebarChildren.push(new Paragraph({ text: '' }))
    }

    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: {
          top: NO_BORDER,
          bottom: NO_BORDER,
          left: NO_BORDER,
          right: NO_BORDER,
          insideHorizontal: NO_BORDER,
          insideVertical: {
            style: BorderStyle.SINGLE,
            size: 6,
            color: borderHex,
          },
        },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: 72, type: WidthType.PERCENTAGE },
                margins: { top: 0, bottom: 0, left: 0, right: 240 },
                children: mainChildren,
              }),
              new TableCell({
                width: { size: 28, type: WidthType.PERCENTAGE },
                margins: { top: 0, bottom: 0, left: 220, right: 0 },
                children: sidebarChildren,
              }),
            ],
          }),
        ],
      }),
    )
  } else {
    children.push(...buildPreambleParagraphs())
    // 优先按约定章节顺序输出，未识别的自定义章节追加在末尾以防内容丢失
    for (const name of NAMED_SECTIONS) {
      children.push(...buildSectionParagraphs(name, parsed.named[name], false))
    }
    for (const extra of parsed.unrecognized) {
      children.push(...buildSectionParagraphs(extra.title, extra.body, false))
    }
  }

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              // A4 尺寸（twips）：210mm × 297mm = 11906 × 16838
              width: 11906,
              height: 16838,
            },
            margin: {
              top: 900,
              right: 900,
              bottom: 900,
              left: 900,
            },
          },
        },
        children,
      },
    ],
  })

  return Packer.toBuffer(doc)
}
