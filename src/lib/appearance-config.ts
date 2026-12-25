'use client'

/**
 * 简历预览与 Markdown 编辑器的客户端外观偏好 Store。
 * 基于 `useSyncExternalStore` + `localStorage` 实现跨组件即时同步与安全边界校验，
 * 不走服务端持久化。
 */
import { useSyncExternalStore } from 'react'
import {
  DEFAULT_PREVIEW_STYLE,
  PREVIEW_FONT_FAMILIES,
  PREVIEW_LETTER_SPACINGS,
  PREVIEW_SECTION_GAPS,
  RESUME_ACCENT_PALETTES,
  normalizePreviewStyle,
  type PreviewFontFamily,
  type PreviewLetterSpacing,
  type PreviewSectionGap,
  type PreviewStyleConfig,
  type ResumeAccentTheme,
} from '@/lib/resume-style'

export {
  DEFAULT_PREVIEW_STYLE,
  PREVIEW_FONT_FAMILIES,
  PREVIEW_LETTER_SPACINGS,
  PREVIEW_SECTION_GAPS,
  RESUME_ACCENT_PALETTES,
  type PreviewFontFamily,
  type PreviewLetterSpacing,
  type PreviewSectionGap,
  type PreviewStyleConfig,
  type ResumeAccentTheme,
}

export type EditorColorTheme = 'auto' | 'light' | 'dark'

export type AppearanceConfig = PreviewStyleConfig & {
  // Markdown 源码编辑器外观
  editorTheme: EditorColorTheme
  editorFontSize: number // 12 | 13 | 14 | 15 | 16
  editorLineHeight: number // 1.5 | 1.7 | 1.9
  editorLetterSpacing: number // 0 | 0.3 | 0.6
  editorLineNumbers: boolean
  editorWordWrap: boolean
}

export const DEFAULT_APPEARANCE_CONFIG: AppearanceConfig = {
  ...DEFAULT_PREVIEW_STYLE,
  editorTheme: 'auto',
  editorFontSize: 13,
  editorLineHeight: 1.7,
  editorLetterSpacing: 0,
  editorLineNumbers: true,
  editorWordWrap: true,
}

const STORAGE_KEY = 'smart-resume-appearance-v1'
const listeners = new Set<() => void>()

function loadFromStorage(): AppearanceConfig {
  // SSR 阶段没有 window，直接回退默认配置以保证水合一致
  if (typeof window === 'undefined') return DEFAULT_APPEARANCE_CONFIG
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_APPEARANCE_CONFIG
    const parsed = JSON.parse(raw) as Partial<AppearanceConfig>
    // 逐字段做枚举与数值范围校验，防止旧版本脏数据导致样式异常
    return {
      ...normalizePreviewStyle(parsed),
      editorTheme:
        parsed.editorTheme === 'auto' ||
        parsed.editorTheme === 'light' ||
        parsed.editorTheme === 'dark'
          ? parsed.editorTheme
          : DEFAULT_APPEARANCE_CONFIG.editorTheme,
      editorFontSize:
        typeof parsed.editorFontSize === 'number' &&
        parsed.editorFontSize >= 11 &&
        parsed.editorFontSize <= 20
          ? parsed.editorFontSize
          : DEFAULT_APPEARANCE_CONFIG.editorFontSize,
      editorLineHeight:
        typeof parsed.editorLineHeight === 'number' &&
        parsed.editorLineHeight >= 1.3 &&
        parsed.editorLineHeight <= 2.2
          ? parsed.editorLineHeight
          : DEFAULT_APPEARANCE_CONFIG.editorLineHeight,
      editorLetterSpacing:
        typeof parsed.editorLetterSpacing === 'number' &&
        parsed.editorLetterSpacing >= 0 &&
        parsed.editorLetterSpacing <= 2
          ? parsed.editorLetterSpacing
          : DEFAULT_APPEARANCE_CONFIG.editorLetterSpacing,
      editorLineNumbers:
        typeof parsed.editorLineNumbers === 'boolean'
          ? parsed.editorLineNumbers
          : DEFAULT_APPEARANCE_CONFIG.editorLineNumbers,
      editorWordWrap:
        typeof parsed.editorWordWrap === 'boolean'
          ? parsed.editorWordWrap
          : DEFAULT_APPEARANCE_CONFIG.editorWordWrap,
    }
  } catch {
    return DEFAULT_APPEARANCE_CONFIG
  }
}

let currentConfig: AppearanceConfig = loadFromStorage()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot(): AppearanceConfig {
  return currentConfig
}

// 服务端快照固定返回默认值，避免 Next.js 水合阶段出现客户端/服务端配置不一致
function getServerSnapshot(): AppearanceConfig {
  return DEFAULT_APPEARANCE_CONFIG
}

/**
 * 局部更新外观偏好，立即持久化到 localStorage 并通知所有订阅组件重绘。
 */
export function updateAppearanceConfig(patch: Partial<AppearanceConfig>) {
  currentConfig = { ...currentConfig, ...patch }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(currentConfig))
    } catch {
      // 忽略配额超限或隐私模式写入失败
    }
  }
  for (const listener of listeners) {
    listener()
  }
}

export function resetAppearanceConfig() {
  currentConfig = DEFAULT_APPEARANCE_CONFIG
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(STORAGE_KEY)
    } catch {
      // 忽略删除异常
    }
  }
  for (const listener of listeners) {
    listener()
  }
}

export function useAppearanceConfig(): AppearanceConfig {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
