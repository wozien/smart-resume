/**
 * 服务端 Better Auth 配置与懒加载单例。
 * 通过 Drizzle 适配器连接 Neon Postgres，支持邮箱密码登录与会话 Cookie 缓存。
 */
import { drizzleAdapter } from '@better-auth/drizzle-adapter'
import { betterAuth } from 'better-auth'
import { nextCookies } from 'better-auth/next-js'
import { getDb } from '@/db'
import * as schema from '@/db/schema'

function createAuth() {
  return betterAuth({
    database: drizzleAdapter(getDb(), {
      provider: 'pg',
      schema: {
        user: schema.user,
        session: schema.session,
        account: schema.account,
        verification: schema.verification,
      },
    }),
    emailAndPassword: {
      enabled: true,
      sendResetPassword: async ({ user, url }) => {
        // 开发环境直接打印重置链接，生产环境需接入真实邮件服务后再放开
        if (process.env.NODE_ENV !== 'production') {
          console.info(`[reset-password] ${user.email} ${url}`)
          return
        }
        throw new Error('邮件服务未配置')
      },
    },
    session: {
      cookieCache: { enabled: true, maxAge: 5 * 60 },
    },
    plugins: [nextCookies()],
  })
}

let authInstance: ReturnType<typeof createAuth> | undefined

/**
 * 延迟初始化 Auth 实例，避免构建阶段未注入 DATABASE_URL 时直接报错。
 */
export function getAuth() {
  if (!authInstance) authInstance = createAuth()
  return authInstance
}

// 使用 Proxy 透传调用，确保模块顶层静态 import 也不会提前触发数据库连接
export const auth = new Proxy({} as ReturnType<typeof createAuth>, {
  get(_target, property, receiver) {
    const value = Reflect.get(getAuth(), property, receiver)
    return typeof value === 'function' ? value.bind(getAuth()) : value
  },
})
