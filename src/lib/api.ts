/**
 * 前端统一 API 请求封装：自动处理 JSON 请求头、错误体解析与 204 空响应。
 * 供客户端组件与 TanStack Query 调用，禁止直接访问服务端数据库。
 */
export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers)
  // 仅在存在请求体且未显式指定类型时默认按 JSON 提交
  if (init?.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const res = await fetch(path, { ...init, headers })

  if (!res.ok) {
    let message = res.statusText
    try {
      // 约定后端错误统一返回 { error: string }，无法解析时回退到 statusText
      const body = (await res.json()) as { error?: string }
      if (body?.error) message = body.error
    } catch {
      // 保持默认 statusText
    }
    throw new ApiError(res.status, message)
  }

  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}
