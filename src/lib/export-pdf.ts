/**
 * 服务端 PDF 简历导出器（基于 pdf-lib + fontkit）。
 * 接收前端预览一致的样式配置（主题色、字体、字号、行高、字间距、章节间距），
 * 完整保留加粗、斜体、行内代码、可点击超链接及单/双栏 A4 分页布局。
 */
import fontkit from '@pdf-lib/fontkit'
import { PDFDocument, PDFString, rgb, type RGB } from 'pdf-lib'
import { NAMED_SECTIONS, type TemplateId } from '@/lib/constants'
import {
  parseInlineMarkdown,
  parseMarkdownBlocks,
  type InlineMdToken,
} from '@/lib/md-text'
import { parseResumeBody } from '@/lib/resume-sections'
import {
  PREVIEW_LETTER_SPACINGS,
  PREVIEW_SECTION_GAPS,
  RESUME_ACCENT_PALETTES,
  hexToRgbUnit,
  normalizePreviewStyle,
  type PreviewFontFamily,
  type PreviewStyleConfig,
} from '@/lib/resume-style'

const FONT_URLS = {
  sansRegular:
    'https://cdn.jsdelivr.net/fontsource/fonts/noto-sans-sc@5.2.8/chinese-simplified-400-normal.ttf',
  sansBold:
    'https://cdn.jsdelivr.net/fontsource/fonts/noto-sans-sc@5.2.8/chinese-simplified-700-normal.ttf',
  serifRegular:
    'https://cdn.jsdelivr.net/fontsource/fonts/noto-serif-sc@5.2.8/chinese-simplified-400-normal.ttf',
  serifBold:
    'https://cdn.jsdelivr.net/fontsource/fonts/noto-serif-sc@5.2.8/chinese-simplified-700-normal.ttf',
} as const

type FontKey = keyof typeof FONT_URLS

// 按字体与字重缓存下载后的 TTF 字节流，避免每次导出重复拉取
const fontCache = new Map<FontKey, Promise<ArrayBuffer>>()

function fetchFontBytes(key: FontKey): Promise<ArrayBuffer> {
  const existing = fontCache.get(key)
  if (existing) return existing
  const promise = fetch(FONT_URLS[key])
    .then(async (res) => {
      if (!res.ok) throw new Error(`无法加载字体：${key}`)
      return res.arrayBuffer()
    })
    .catch((err) => {
      // 拉取失败时移除缓存，允许下次请求重试
      fontCache.delete(key)
      throw err
    })
  fontCache.set(key, promise)
  return promise
}

type PdfFont = Awaited<ReturnType<PDFDocument['embedFont']>>

/**
 * 加载与预览字体族对应的常规/粗体字体；若衬线体或粗体加载失败则平滑回退到无衬线常规体。
 */
async function loadFontPair(
  pdf: PDFDocument,
  family: PreviewFontFamily,
): Promise<{ regular: PdfFont; bold: PdfFont }> {
  const regularKey: FontKey = family === 'serif' ? 'serifRegular' : 'sansRegular'
  const boldKey: FontKey = family === 'serif' ? 'serifBold' : 'sansBold'

  let regularBytes: ArrayBuffer
  try {
    regularBytes = await fetchFontBytes(regularKey)
  } catch {
    if (regularKey !== 'sansRegular') {
      regularBytes = await fetchFontBytes('sansRegular')
    } else {
      throw new Error('无法加载中文字体，请稍后重试')
    }
  }

  let boldBytes: ArrayBuffer | null = null
  try {
    boldBytes = await fetchFontBytes(boldKey)
  } catch {
    // 粗体字重不可用时回退为常规体，不阻断导出
    boldBytes = null
  }

  const regular = await pdf.embedFont(regularBytes)
  const bold = boldBytes ? await pdf.embedFont(boldBytes) : regular
  return { regular, bold }
}

type StyledSegment = {
  text: string
  bold?: boolean
  italic?: boolean
  code?: boolean
  href?: string
  width: number
}

type WrappedRichLine = {
  segments: StyledSegment[]
  totalWidth: number
}

function measureTextWidth(
  font: PdfFont,
  text: string,
  size: number,
  extraLetterSpacing: number,
): number {
  if (!text) return 0
  const base = font.widthOfTextAtSize(text, size)
  if (extraLetterSpacing <= 0 || text.length <= 1) return base
  return base + (text.length - 1) * extraLetterSpacing
}

/**
 * 将行内富文本 token 按字符宽度逐行折行，同时保留加粗、斜体、行内代码与超链接元数据。
 */
function wrapRichTokens(
  tokens: InlineMdToken[],
  regularFont: PdfFont,
  boldFont: PdfFont,
  size: number,
  maxWidth: number,
  extraLetterSpacing: number,
): WrappedRichLine[] {
  const lines: WrappedRichLine[] = []
  let currentSegs: StyledSegment[] = []
  let currentWidth = 0

  const pushLine = () => {
    lines.push({ segments: currentSegs, totalWidth: currentWidth })
    currentSegs = []
    currentWidth = 0
  }

  const appendChar = (
    ch: string,
    token: InlineMdToken,
    charWidth: number,
  ) => {
    const last = currentSegs[currentSegs.length - 1]
    if (
      last &&
      Boolean(last.bold) === Boolean(token.bold) &&
      Boolean(last.italic) === Boolean(token.italic) &&
      Boolean(last.code) === Boolean(token.code) &&
      last.href === token.href
    ) {
      last.text += ch
      last.width += charWidth
    } else {
      currentSegs.push({
        text: ch,
        bold: token.bold,
        italic: token.italic,
        code: token.code,
        href: token.href,
        width: charWidth,
      })
    }
    currentWidth += charWidth
  }

  for (const token of tokens) {
    const activeFont = token.bold ? boldFont : regularFont
    for (const ch of Array.from(token.text)) {
      if (ch === '\n') {
        pushLine()
        continue
      }
      const chWidth =
        activeFont.widthOfTextAtSize(ch, size) +
        (extraLetterSpacing > 0 ? extraLetterSpacing : 0)
      if (currentWidth + chWidth > maxWidth && currentSegs.length > 0) {
        pushLine()
      }
      appendChar(ch, token, chWidth)
    }
  }

  if (currentSegs.length > 0 || lines.length === 0) {
    lines.push({ segments: currentSegs, totalWidth: currentWidth })
  }
  return lines
}

export async function buildPdf(
  body: string,
  templateId: TemplateId,
  rawStyle?: Partial<PreviewStyleConfig>,
) {
  const style = normalizePreviewStyle(rawStyle)
  const parsed = parseResumeBody(body)
  const pdf = await PDFDocument.create()
  pdf.registerFontkit(fontkit)
  const { regular, bold } = await loadFontPair(pdf, style.previewFontFamily)

  // A4 尺寸（pt）：210mm × 297mm = 595.28pt × 841.89pt
  const pageSize: [number, number] = [595.28, 841.89]
  const margin = 46
  const ink = rgb(0.08, 0.08, 0.17)
  const muted = rgb(0.34, 0.35, 0.47)
  const dividerColor = rgb(0.91, 0.91, 0.95)
  const codeBgColor = rgb(0.96, 0.97, 0.99)
  const accentUnit = hexToRgbUnit(
    RESUME_ACCENT_PALETTES[style.accentTheme].primary,
  )
  const accent = rgb(accentUnit.r, accentUnit.g, accentUnit.b)

  // 将网页预览像素字号映射到 A4 印刷 pt（13px -> ~10.1pt），与预览保持一致比例
  const bodySize = Number((style.previewFontSize * 0.78).toFixed(2))
  const sectionTitleSize = Number((bodySize + 1.4).toFixed(2))
  const subheadingSize = Number((bodySize + 0.5).toFixed(2))
  const nameSize = Number((bodySize * 1.85).toFixed(2))
  const lineStep = Number((bodySize * style.previewLineHeight).toFixed(2))
  const extraLetterSpacing = Number(
    (PREVIEW_LETTER_SPACINGS[style.previewLetterSpacing].em * bodySize).toFixed(
      2,
    ),
  )
  const sectionGap = Number(
    (PREVIEW_SECTION_GAPS[style.previewSectionGap].px * 0.65).toFixed(2),
  )

  let page = pdf.addPage(pageSize)
  let y = page.getHeight() - margin
  const dual = templateId === 'double'
  const fullWidth = page.getWidth() - margin * 2
  const columnGap = 22
  const sidebarWidth = 148
  const mainWidth = dual ? fullWidth - sidebarWidth - columnGap : fullWidth
  const sidebarX = margin + mainWidth + columnGap

  const newPage = () => {
    page = pdf.addPage(pageSize)
    y = page.getHeight() - margin
  }

  const ensure = (needed: number) => {
    if (y - needed < margin) newPage()
  }

  /**
   * 逐字符绘制带字间距的文本片段；字间距为 0 时直接整段绘制以获得最佳速度与字偶距。
   */
  const drawStyledText = (
    text: string,
    x: number,
    baselineY: number,
    size: number,
    font: PdfFont,
    color: RGB,
  ) => {
    if (!text) return
    if (extraLetterSpacing <= 0) {
      page.drawText(text, { x, y: baselineY, size, font, color })
      return
    }
    let cursorX = x
    for (const ch of Array.from(text)) {
      page.drawText(ch, { x: cursorX, y: baselineY, size, font, color })
      cursorX += font.widthOfTextAtSize(ch, size) + extraLetterSpacing
    }
  }

  const drawRichLines = (
    lines: WrappedRichLine[],
    opts: {
      size: number
      step: number
      x: number
      width: number
      baseColor?: RGB
      align?: 'left' | 'center'
      bulletPrefix?: boolean
    },
  ) => {
    const baseColor = opts.baseColor ?? ink
    const bulletIndent = opts.bulletPrefix ? 11 : 0

    lines.forEach((line, lineIdx) => {
      ensure(opts.step)
      const baselineY = y - opts.size
      let cursorX = opts.x + bulletIndent
      if (opts.align === 'center') {
        cursorX = opts.x + Math.max(0, (opts.width - line.totalWidth) / 2)
      }

      if (opts.bulletPrefix && lineIdx === 0) {
        page.drawText('•', {
          x: opts.x + 1,
          y: baselineY,
          size: opts.size,
          font: regular,
          color: accent,
        })
      }

      for (const seg of line.segments) {
        const segFont = seg.bold ? bold : regular
        const segColor = seg.href
          ? accent
          : seg.italic
            ? muted
            : baseColor

        if (seg.code) {
          page.drawRectangle({
            x: cursorX - 1.5,
            y: baselineY - 2,
            width: seg.width + 3,
            height: opts.size + 3,
            color: codeBgColor,
          })
        }

        drawStyledText(seg.text, cursorX, baselineY, opts.size, segFont, segColor)

        if (seg.href) {
          // 为超链接绘制细下划线并注册可点击 PDF URI 注释
          page.drawLine({
            start: { x: cursorX, y: baselineY - 1.5 },
            end: { x: cursorX + seg.width, y: baselineY - 1.5 },
            thickness: 0.6,
            color: accent,
          })
          const annot = pdf.context.obj({
            Type: 'Annot',
            Subtype: 'Link',
            Rect: [
              cursorX,
              baselineY - 2,
              cursorX + seg.width,
              baselineY + opts.size + 1,
            ],
            Border: [0, 0, 0],
            A: {
              Type: 'Action',
              S: 'URI',
              URI: PDFString.of(seg.href),
            },
          })
          page.node.addAnnot(pdf.context.register(annot))
        }

        cursorX += seg.width
      }

      y -= opts.step
    })
  }

  const drawSection = (
    title: string,
    content: string | undefined,
    x = margin,
    width = mainWidth,
  ) => {
    if (!content?.trim()) return
    ensure(sectionTitleSize + 20)
    drawStyledText(
      title,
      x,
      y - sectionTitleSize,
      sectionTitleSize,
      bold,
      accent,
    )
    y -= sectionTitleSize + 5
    page.drawRectangle({
      x,
      y,
      width,
      height: 0.8,
      color: dividerColor,
    })
    y -= 7

    for (const block of parseMarkdownBlocks(content)) {
      if (block.type === 'heading') {
        const tokens = parseInlineMarkdown(block.text, { bold: true })
        const wrapped = wrapRichTokens(
          tokens,
          regular,
          bold,
          subheadingSize,
          width,
          extraLetterSpacing,
        )
        drawRichLines(wrapped, {
          size: subheadingSize,
          step: subheadingSize * Math.min(style.previewLineHeight, 1.55),
          x,
          width,
          baseColor: ink,
        })
        y -= 2.5
      } else if (block.type === 'list') {
        for (const item of block.items) {
          const tokens = parseInlineMarkdown(item)
          const wrapped = wrapRichTokens(
            tokens,
            regular,
            bold,
            bodySize,
            Math.max(40, width - 11),
            extraLetterSpacing,
          )
          drawRichLines(wrapped, {
            size: bodySize,
            step: lineStep,
            x,
            width,
            baseColor: ink,
            bulletPrefix: true,
          })
          y -= 2.5
        }
        y -= 3
      } else {
        const tokens = parseInlineMarkdown(block.text)
        const wrapped = wrapRichTokens(
          tokens,
          regular,
          bold,
          bodySize,
          width,
          extraLetterSpacing,
        )
        drawRichLines(wrapped, {
          size: bodySize,
          step: lineStep,
          x,
          width,
          baseColor: ink,
        })
        y -= 4
      }
    }

    y -= sectionGap
  }

  // 文首绘制（单栏居中横跨整页，双栏居中在主栏顶部，与网页预览一致）
  const drawPreamble = (x: number, width: number) => {
    if (!parsed.preamble) return
    const lines = parsed.preamble
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)

    lines.forEach((rawLine, index) => {
      const headingMatch = rawLine.match(/^#{1,3}\s+(.+)$/)
      const cleanLine = headingMatch ? headingMatch[1].trim() : rawLine
      const isName = index === 0
      const size = isName ? nameSize : Math.max(9, bodySize - 0.5)
      const tokens = parseInlineMarkdown(cleanLine, isName ? { bold: true } : undefined)
      const wrapped = wrapRichTokens(
        tokens,
        regular,
        bold,
        size,
        width,
        extraLetterSpacing,
      )
      drawRichLines(wrapped, {
        size,
        step: size * 1.35,
        x,
        width,
        baseColor: isName ? ink : muted,
        align: 'center',
      })
      if (isName) y -= 2
    })
    y -= 6
    page.drawRectangle({
      x,
      y,
      width,
      height: 0.7,
      color: dividerColor,
    })
    y -= sectionGap
  }

  const mainOrder = ['个人总结', '工作经历', '教育经历', '项目经历'] as const

  if (dual) {
    const firstPage = page
    const startY = y

    // 双栏模式：先在第一页右侧绘制「技能」侧栏与左分割线
    if (parsed.named['技能']?.trim()) {
      drawSection('技能', parsed.named['技能'], sidebarX, sidebarWidth)
      const sidebarEndY = page === firstPage ? y : margin
      firstPage.drawLine({
        start: { x: sidebarX - columnGap / 2, y: startY },
        end: { x: sidebarX - columnGap / 2, y: Math.max(margin, sidebarEndY) },
        thickness: 0.7,
        color: dividerColor,
      })
    }

    // 切回第一页顶部绘制左侧主栏（文首 + 4 个主章节 + 扩展章节）
    page = firstPage
    y = startY
    drawPreamble(margin, mainWidth)
    for (const name of mainOrder) {
      drawSection(name, parsed.named[name], margin, mainWidth)
    }
    for (const extra of parsed.unrecognized) {
      drawSection(extra.title, extra.body, margin, mainWidth)
    }
  } else {
    drawPreamble(margin, fullWidth)
    for (const name of NAMED_SECTIONS) {
      drawSection(name, parsed.named[name], margin, fullWidth)
    }
    for (const extra of parsed.unrecognized) {
      drawSection(extra.title, extra.body, margin, fullWidth)
    }
  }

  // 避免未使用辅助函数告警（保留供扩展）
  void measureTextWidth

  return pdf.save()
}
