/**
 * 前后端共享的简历视觉样式配置（主题色、字体、字号、行高、字间距、章节间距）。
 * 纯同构模块（无浏览器依赖），供客户端预览与服务端 PDF / Word 导出共用，消除“所见非所得”。
 */

export type ResumeAccentTheme = 'indigo' | 'slate' | 'emerald' | 'rose' | 'amber'
export type PreviewFontFamily = 'sans' | 'serif' | 'mono'
export type PreviewSectionGap = 'compact' | 'normal' | 'relaxed'
export type PreviewLetterSpacing = 'normal' | 'wide' | 'wider'

export type PreviewStyleConfig = {
  accentTheme: ResumeAccentTheme
  previewFontFamily: PreviewFontFamily
  previewFontSize: number // 12 | 13 | 14 | 15
  previewLineHeight: number // 1.45 | 1.65 | 1.85
  previewLetterSpacing: PreviewLetterSpacing
  previewSectionGap: PreviewSectionGap
}

export const DEFAULT_PREVIEW_STYLE: PreviewStyleConfig = {
  accentTheme: 'indigo',
  previewFontFamily: 'sans',
  previewFontSize: 13,
  previewLineHeight: 1.65,
  previewLetterSpacing: 'normal',
  previewSectionGap: 'normal',
}

export const RESUME_ACCENT_PALETTES: Record<
  ResumeAccentTheme,
  { label: string; primary: string; softBg: string; border: string }
> = {
  indigo: {
    label: '经典靛蓝',
    primary: '#5A6ACF',
    softBg: '#EEF0FF',
    border: '#D8DCFF',
  },
  slate: {
    label: '商务深灰',
    primary: '#334155',
    softBg: '#F1F5F9',
    border: '#CBD5E1',
  },
  emerald: {
    label: '松石翠绿',
    primary: '#0D9488',
    softBg: '#CCFBF1',
    border: '#99F6E4',
  },
  rose: {
    label: '典雅绯红',
    primary: '#E11D48',
    softBg: '#FFE4E6',
    border: '#FECDD3',
  },
  amber: {
    label: '暖金琥珀',
    primary: '#D97706',
    softBg: '#FEF3C7',
    border: '#FDE68A',
  },
}

export const PREVIEW_FONT_FAMILIES: Record<
  PreviewFontFamily,
  { label: string; css: string }
> = {
  sans: {
    label: '现代无衬线',
    css: 'Inter, -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif',
  },
  serif: {
    label: '经典衬线体',
    css: '"Noto Serif SC", "Songti SC", "SimSun", Georgia, serif',
  },
  mono: {
    label: '等宽技术体',
    css: 'var(--font-mono), ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  },
}

export const PREVIEW_LETTER_SPACINGS: Record<
  PreviewLetterSpacing,
  { label: string; css: string; em: number }
> = {
  normal: { label: '标准', css: '0em', em: 0 },
  wide: { label: '舒展', css: '0.025em', em: 0.025 },
  wider: { label: '宽松', css: '0.05em', em: 0.05 },
}

export const PREVIEW_SECTION_GAPS: Record<
  PreviewSectionGap,
  { label: string; px: number }
> = {
  compact: { label: '紧凑', px: 12 },
  normal: { label: '标准', px: 18 },
  relaxed: { label: '宽松', px: 24 },
}

/**
 * 对外部传入的导出样式参数做安全归一化，防止非法枚举或极端数值导致导出排版崩溃。
 */
export function normalizePreviewStyle(
  input?: Partial<PreviewStyleConfig> | null,
): PreviewStyleConfig {
  if (!input || typeof input !== 'object') return DEFAULT_PREVIEW_STYLE
  return {
    accentTheme:
      input.accentTheme && input.accentTheme in RESUME_ACCENT_PALETTES
        ? input.accentTheme
        : DEFAULT_PREVIEW_STYLE.accentTheme,
    previewFontFamily:
      input.previewFontFamily &&
      input.previewFontFamily in PREVIEW_FONT_FAMILIES
        ? input.previewFontFamily
        : DEFAULT_PREVIEW_STYLE.previewFontFamily,
    previewFontSize:
      typeof input.previewFontSize === 'number' &&
      Number.isFinite(input.previewFontSize) &&
      input.previewFontSize >= 11 &&
      input.previewFontSize <= 18
        ? input.previewFontSize
        : DEFAULT_PREVIEW_STYLE.previewFontSize,
    previewLineHeight:
      typeof input.previewLineHeight === 'number' &&
      Number.isFinite(input.previewLineHeight) &&
      input.previewLineHeight >= 1.2 &&
      input.previewLineHeight <= 2.2
        ? input.previewLineHeight
        : DEFAULT_PREVIEW_STYLE.previewLineHeight,
    previewLetterSpacing:
      input.previewLetterSpacing &&
      input.previewLetterSpacing in PREVIEW_LETTER_SPACINGS
        ? input.previewLetterSpacing
        : DEFAULT_PREVIEW_STYLE.previewLetterSpacing,
    previewSectionGap:
      input.previewSectionGap &&
      input.previewSectionGap in PREVIEW_SECTION_GAPS
        ? input.previewSectionGap
        : DEFAULT_PREVIEW_STYLE.previewSectionGap,
  }
}

/**
 * 将 #RRGGBB 颜色解析为 0~1 浮点 RGB（供 pdf-lib 使用）。
 */
export function hexToRgbUnit(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace(/^#/, '')
  const r = Number.parseInt(clean.slice(0, 2), 16)
  const g = Number.parseInt(clean.slice(2, 4), 16)
  const b = Number.parseInt(clean.slice(4, 6), 16)
  if ([r, g, b].some((v) => Number.isNaN(v))) {
    return { r: 0.35, g: 0.42, b: 0.81 }
  }
  return { r: r / 255, g: g / 255, b: b / 255 }
}
