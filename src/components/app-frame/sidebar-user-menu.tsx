'use client'

import {
  LogOut,
  Monitor,
  Moon,
  Palette,
  Settings,
  Sun,
  UserRound,
} from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useTheme } from 'next-themes'
import { useState } from 'react'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { authClient } from '@/lib/auth-client'
import { cn } from '@/lib/utils'

const THEME_OPTIONS = [
  { id: 'light', label: '浅色', icon: Sun },
  { id: 'dark', label: '暗黑', icon: Moon },
  { id: 'system', label: '系统', icon: Monitor },
] as const

export function SidebarUserMenu({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean
  onNavigate?: () => void
}) {
  const router = useRouter()
  const [popoverOpen, setPopoverOpen] = useState(false)
  const { theme, setTheme } = useTheme()
  const { data: session } = authClient.useSession()

  const avatarInitial = (session?.user.name || session?.user.email || '用')
    .slice(0, 1)
    .toUpperCase()

  async function signOut() {
    setPopoverOpen(false)
    await authClient.signOut()
    router.replace('/login')
  }

  return (
    <div className={cn('mt-auto', collapsed ? 'p-2' : 'p-2.5')}>
      <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
        <PopoverTrigger
          openOnHover
          delay={100}
          closeDelay={180}
          render={
            <button
              type="button"
              aria-label="个人中心菜单"
              className={cn(
                'flex w-full items-center rounded-xl text-left transition-colors outline-none hover:bg-[#F6F7FB] focus-visible:ring-2 focus-visible:ring-[#5A6ACF]/40',
                collapsed ? 'justify-center p-1.5' : 'gap-2.5 px-2.5 py-2',
              )}
            />
          }
        >
          <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-[#EEF0FF] to-[#E0E4FF] text-[13px] font-semibold text-[#5A6ACF] ring-1 ring-[#5A6ACF]/15">
            {avatarInitial}
          </div>
          {collapsed ? null : (
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold text-[#14152B]">
                {session?.user.name ?? '用户'}
              </p>
              <p className="truncate text-[11px] text-[#8C8FA8]">
                {session?.user.email}
              </p>
            </div>
          )}
        </PopoverTrigger>

        <PopoverContent
          side={collapsed ? 'right' : 'top'}
          align="start"
          sideOffset={10}
          className="w-56 gap-1 rounded-2xl border border-[#E7E9F3] bg-white p-2 shadow-[0_16px_48px_rgba(20,21,43,.14)] ring-0"
        >
          <div className="mb-1 border-b border-[#F1F2F8] px-2.5 py-2">
            <p className="truncate text-[13px] font-semibold text-[#14152B]">
              {session?.user.name ?? '用户'}
            </p>
            <p className="truncate text-[11px] text-[#8C8FA8]">
              {session?.user.email}
            </p>
          </div>

          <Link
            href="/account"
            onClick={() => {
              setPopoverOpen(false)
              onNavigate?.()
            }}
            className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-medium text-[#14152B] transition-colors hover:bg-[#F6F7FB]"
          >
            <UserRound className="size-4 text-[#565A78]" />
            个人中心
          </Link>

          <Link
            href="/settings"
            onClick={() => {
              setPopoverOpen(false)
              onNavigate?.()
            }}
            className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-medium text-[#14152B] transition-colors hover:bg-[#F6F7FB]"
          >
            <Settings className="size-4 text-[#565A78]" />
            设置
          </Link>

          <div className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5">
            <span className="inline-flex items-center gap-2.5 text-[13px] font-medium text-[#14152B]">
              <Palette className="size-4 text-[#565A78]" />
              外观
            </span>
            <div
              role="radiogroup"
              aria-label="界面外观切换"
              className="flex items-center rounded-lg border border-[#E7E9F3] bg-[#F6F7FB] p-0.5"
            >
              {THEME_OPTIONS.map((item) => {
                const Icon = item.icon
                const active = (theme ?? 'light') === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    aria-label={item.label}
                    title={item.label}
                    onClick={() => setTheme(item.id)}
                    className={cn(
                      'flex size-6 items-center justify-center rounded-md transition-all outline-none',
                      active
                        ? 'bg-white text-[#5A6ACF] shadow-2xs'
                        : 'text-[#8C8FA8] hover:text-[#14152B]',
                    )}
                  >
                    <Icon className="size-3.5" />
                  </button>
                )
              })}
            </div>
          </div>

          <div className="my-1 h-px bg-border" />

          <button
            type="button"
            onClick={() => void signOut()}
            className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] font-medium text-[#B42318] transition-colors hover:bg-[#FEF3F2]"
          >
            <LogOut className="size-4" />
            退出登录
          </button>
        </PopoverContent>
      </Popover>
    </div>
  )
}
