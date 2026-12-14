'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { Eye, EyeOff } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { AuthCard, AuthLink, AuthShell } from '@/components/auth-card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { authClient } from '@/lib/auth-client'

const REMEMBERED_LOGIN_KEY = 'smart-resume:remembered-login'

const schema = z.object({
  email: z.string().email('请输入有效邮箱'),
  password: z.string().min(8, '密码至少 8 位'),
  rememberPassword: z.boolean(),
})

type Values = z.infer<typeof schema>

function readRememberedLogin(): Values {
  if (typeof window === 'undefined') {
    return { email: '', password: '', rememberPassword: false }
  }
  try {
    const raw = window.localStorage.getItem(REMEMBERED_LOGIN_KEY)
    if (!raw) return { email: '', password: '', rememberPassword: false }
    const parsed = JSON.parse(raw) as { email?: unknown; password?: unknown }
    if (typeof parsed.email === 'string' && typeof parsed.password === 'string') {
      return {
        email: parsed.email,
        password: parsed.password,
        rememberPassword: true,
      }
    }
  } catch {
    // ignore storage errors
  }
  return { email: '', password: '', rememberPassword: false }
}

function writeRememberedLogin(email: string, password: string, remember: boolean) {
  try {
    if (remember) {
      window.localStorage.setItem(
        REMEMBERED_LOGIN_KEY,
        JSON.stringify({ email, password }),
      )
    } else {
      window.localStorage.removeItem(REMEMBERED_LOGIN_KEY)
    }
  } catch {
    // private mode / quota
  }
}

export default function LoginPage() {
  const router = useRouter()
  const [formError, setFormError] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: readRememberedLogin(),
  })

  async function onSubmit(values: Values) {
    setFormError('')
    const { error } = await authClient.signIn.email({
      email: values.email,
      password: values.password,
      rememberMe: values.rememberPassword,
      callbackURL: '/',
    })
    if (error) {
      setFormError(error.message ?? '登录失败')
      return
    }
    writeRememberedLogin(values.email, values.password, values.rememberPassword)
    router.replace('/')
  }

  return (
    <AuthShell>
      <AuthCard
        title="登录"
        subtitle="进入你的简历工作台"
        footer={
          <>
            还没有账号？<AuthLink href="/register">注册</AuthLink>
          </>
        }
      >
        <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
          <div className="space-y-1.5">
            <Label htmlFor="email">邮箱</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              className="h-11"
              {...form.register('email')}
            />
            {form.formState.errors.email ? (
              <p className="text-sm text-[#B42318]">
                {form.formState.errors.email.message}
              </p>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="password">密码</Label>
              <AuthLink href="/forgot-password">忘记密码</AuthLink>
            </div>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                className="h-11 pr-10"
                {...form.register('password')}
              />
              <button
                type="button"
                aria-label={showPassword ? '隐藏密码' : '显示密码'}
                title={showPassword ? '隐藏密码' : '显示密码'}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute inset-y-0 right-1 flex w-9 items-center justify-center rounded-md text-[#8C8FA8] transition-colors hover:text-[#14152B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5A6ACF]/40"
              >
                {showPassword ? (
                  <EyeOff className="size-4" />
                ) : (
                  <Eye className="size-4" />
                )}
              </button>
            </div>
            {form.formState.errors.password ? (
              <p className="text-sm text-[#B42318]">
                {form.formState.errors.password.message}
              </p>
            ) : null}
          </div>
          <div className="flex items-center justify-between">
            <label
              htmlFor="rememberPassword"
              className="inline-flex cursor-pointer items-center gap-2 text-sm text-[#565A78] select-none"
            >
              <input
                id="rememberPassword"
                type="checkbox"
                className="size-4 rounded border-[#D0D5DD] accent-[#5A6ACF] focus-visible:ring-2 focus-visible:ring-[#5A6ACF]/40"
                {...form.register('rememberPassword')}
              />
              <span>记住密码</span>
            </label>
          </div>
          {formError ? (
            <p className="text-sm text-[#B42318]">{formError}</p>
          ) : null}
          <Button
            type="submit"
            className="h-11 w-full bg-[#5A6ACF] hover:bg-[#4f5dbb]"
            disabled={form.formState.isSubmitting}
          >
            {form.formState.isSubmitting ? '登录中…' : '登录'}
          </Button>
        </form>
      </AuthCard>
    </AuthShell>
  )
}
