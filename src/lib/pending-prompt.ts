/**
 * 跨路由一次性传递「首页首句提问」的暂存工具。
 * 首页新建简历后写入，进入工作区自动读取并立即销毁，避免刷新后重复发送。
 * 同时维护内存 Map 兜底，防止无痕模式或 sessionStorage 禁用时丢失。
 */
const STORAGE_PREFIX = 'pending-resume-prompt:'
const memoryFallback = new Map<string, string>()

export function setPendingPrompt(resumeId: string, prompt: string) {
  const trimmed = prompt.trim()
  if (!trimmed) return
  memoryFallback.set(resumeId, trimmed)
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.setItem(`${STORAGE_PREFIX}${resumeId}`, trimmed)
  } catch {
    // 隐私模式或存储配额已满时退回内存兜底
  }
}

export function takePendingPrompt(resumeId: string): string | null {
  const fromMemory = memoryFallback.get(resumeId) ?? null
  memoryFallback.delete(resumeId)

  if (typeof window === 'undefined') return fromMemory
  try {
    const key = `${STORAGE_PREFIX}${resumeId}`
    const fromStorage = window.sessionStorage.getItem(key)
    if (fromStorage !== null) {
      window.sessionStorage.removeItem(key)
      return fromStorage
    }
  } catch {
    // 忽略存储读取异常，回退使用内存副本
  }
  return fromMemory
}
