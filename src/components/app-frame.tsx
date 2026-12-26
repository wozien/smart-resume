'use client'

import { Menu, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { createContext, useContext, useState, type ReactNode } from 'react'
import { SidebarNav } from '@/components/app-frame/sidebar-nav'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

const SIDEBAR_COLLAPSED_KEY = 'app-sidebar-collapsed'

function readCollapsed(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1'
  } catch {
    return false
  }
}

/** 跨客户端页面切换保留侧栏折叠态，避免重新挂载时闪烁。 */
let collapsedMemory = readCollapsed()

type AppFrameContextValue = {
  collapsed: boolean
  toggleCollapsed: () => void
  openMobileNav: () => void
}

const AppFrameContext = createContext<AppFrameContextValue | null>(null)

export function useAppFrame() {
  const ctx = useContext(AppFrameContext)
  if (!ctx) {
    throw new Error('useAppFrame must be used within AppFrame')
  }
  return ctx
}

const PANE_TOGGLE_CLASS =
  'size-8 shrink-0 text-[#565A78] hover:bg-[#F6F7FB] hover:text-[#14152B]'

export function AppFrameNavButtons({ className }: { className?: string }) {
  const { collapsed, toggleCollapsed, openMobileNav } = useAppFrame()
  const collapseLabel = collapsed ? '展开侧栏' : '折叠侧栏'
  return (
    <div className={cn('flex shrink-0 items-center gap-1', className)}>
      <Button
        variant="ghost"
        size="icon"
        className={cn(PANE_TOGGLE_CLASS, 'lg:hidden')}
        onClick={openMobileNav}
        aria-label="打开导航"
      >
        <Menu className="size-4" />
      </Button>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              className={cn(PANE_TOGGLE_CLASS, 'hidden lg:inline-flex')}
              onClick={toggleCollapsed}
              aria-label={collapseLabel}
            />
          }
        >
          {collapsed ? (
            <PanelLeftOpen className="size-4" />
          ) : (
            <PanelLeftClose className="size-4" />
          )}
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={6}>
          {collapseLabel}
        </TooltipContent>
      </Tooltip>
    </div>
  )
}

export function AppFrame({
  title,
  actions,
  fullBleed = false,
  children,
}: {
  title?: ReactNode
  actions?: ReactNode
  fullBleed?: boolean
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(collapsedMemory)
  const [animateWidth, setAnimateWidth] = useState(false)

  function toggleCollapsed() {
    const next = !collapsed
    collapsedMemory = next
    setAnimateWidth(true)
    setCollapsed(next)
    try {
      window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? '1' : '0')
    } catch {
      // private mode / quota
    }
  }

  return (
    <AppFrameContext.Provider
      value={{
        collapsed,
        toggleCollapsed,
        openMobileNav: () => setOpen(true),
      }}
    >
      <div className="flex h-svh overflow-hidden bg-[#F6F7FB] text-[#14152B]">
        <aside
          className={cn(
            'hidden h-svh shrink-0 overflow-hidden border-r border-[#E7E9F3] bg-white lg:block',
            animateWidth && 'transition-[width] duration-200 ease-out',
            collapsed ? 'w-[72px]' : 'w-60',
          )}
        >
          <SidebarNav collapsed={collapsed} />
        </aside>

        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent side="left" className="w-60 p-0">
            <SheetTitle className="sr-only">我的简历</SheetTitle>
            <SidebarNav onNavigate={() => setOpen(false)} />
          </SheetContent>
        </Sheet>

        {fullBleed ? (
          <div className="flex min-w-0 flex-1 overflow-hidden">{children}</div>
        ) : (
          <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[#F6F7FB]">
            <header className="flex h-14 shrink-0 items-center gap-2 border-b border-[#E7E9F3] bg-white px-4 sm:px-6">
              <AppFrameNavButtons />
              <div className="min-w-0 flex-1 text-[15px] font-bold tracking-tight text-[#14152B]">
                {title}
              </div>
              {actions ? (
                <div className="flex shrink-0 items-center gap-2">
                  {actions}
                </div>
              ) : null}
            </header>
            <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
              {children}
            </div>
          </div>
        )}
      </div>
    </AppFrameContext.Provider>
  )
}
