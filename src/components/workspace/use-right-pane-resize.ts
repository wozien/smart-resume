'use client'

import {
  useCallback,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'

const RIGHT_PANE_WIDTH_KEY = 'workspace-right-pane-width'
const MIN_CHAT_PANE = 360
// 保证右栏顶栏（图标切换 + 模板 + 修订历史 + 导出）及 Diff 操作栏不被裁切
export const MIN_RIGHT_PANE = 420
const DEFAULT_RIGHT_PANE = 560
const RESIZE_STEP = 24

function readRightPaneWidth(): number {
  try {
    const stored = window.localStorage.getItem(RIGHT_PANE_WIDTH_KEY)
    const parsed = stored ? Number(stored) : Number.NaN
    if (Number.isFinite(parsed) && parsed >= MIN_RIGHT_PANE) return parsed
  } catch {
    // private mode / quota
  }
  return DEFAULT_RIGHT_PANE
}

function persistRightPaneWidth(width: number) {
  try {
    window.localStorage.setItem(
      RIGHT_PANE_WIDTH_KEY,
      String(Math.round(width)),
    )
  } catch {
    // private mode / quota
  }
}

function clampRightPaneWidth(next: number, containerWidth: number) {
  const maxRight = Math.max(MIN_RIGHT_PANE, containerWidth - MIN_CHAT_PANE)
  return Math.min(maxRight, Math.max(MIN_RIGHT_PANE, next))
}

/**
 * 管理工作台右侧简历栏的拖拽与键盘调宽逻辑，并持久化宽度到 localStorage。
 */
export function useRightPaneResize() {
  const splitRef = useRef<HTMLDivElement>(null)
  const [rightPaneWidth, setRightPaneWidth] = useState(readRightPaneWidth)
  const [resizing, setResizing] = useState(false)

  const applyRightPaneWidth = useCallback((next: number) => {
    const containerWidth = splitRef.current?.getBoundingClientRect().width ?? 0
    const clamped = clampRightPaneWidth(next, containerWidth || next)
    setRightPaneWidth(clamped)
    persistRightPaneWidth(clamped)
    return clamped
  }, [])

  function handleResizePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    setResizing(true)
  }

  function handleResizePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    const container = splitRef.current?.getBoundingClientRect()
    if (!container) return
    applyRightPaneWidth(container.right - event.clientX)
  }

  function handleResizePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    event.currentTarget.releasePointerCapture(event.pointerId)
    setResizing(false)
  }

  function handleResizeKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      applyRightPaneWidth(rightPaneWidth + RESIZE_STEP)
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      applyRightPaneWidth(rightPaneWidth - RESIZE_STEP)
    } else if (event.key === 'Home') {
      event.preventDefault()
      applyRightPaneWidth(MIN_RIGHT_PANE)
    } else if (event.key === 'End') {
      event.preventDefault()
      const containerWidth = splitRef.current?.getBoundingClientRect().width ?? 0
      applyRightPaneWidth(containerWidth - MIN_CHAT_PANE)
    }
  }

  return {
    splitRef,
    rightPaneWidth,
    resizing,
    handleResizePointerDown,
    handleResizePointerMove,
    handleResizePointerUp,
    handleResizeKeyDown,
  }
}
