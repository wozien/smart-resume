/**
 * Route Handler 统一鉴权守卫：校验 DATABASE_URL 配置与当前登录会话。
 * 未配置数据库返回 503，未登录返回 401，均遵循 `{ error: string }` 响应规范。
 */
import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { getAuth } from '@/lib/auth'

export async function getSessionUser() {
  if (!process.env.DATABASE_URL) return null
  const session = await getAuth().api.getSession({ headers: await headers() })
  return session?.user ?? null
}

export async function requireUser() {
  if (!process.env.DATABASE_URL) {
    return {
      user: null,
      error: NextResponse.json({ error: '数据库未配置' }, { status: 503 }),
    }
  }
  const user = await getSessionUser()
  if (!user) {
    return {
      user: null,
      error: NextResponse.json({ error: '请先登录' }, { status: 401 }),
    }
  }
  return { user, error: null }
}
