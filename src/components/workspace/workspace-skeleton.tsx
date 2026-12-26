'use client'

import { AppFrameNavButtons } from '@/components/app-frame'
import { Skeleton } from '@/components/ui/skeleton'

export function WorkspaceSkeleton() {
  return (
    <div
      className="flex h-full w-full overflow-hidden bg-[#F6F7FB]"
      aria-label="正在加载简历工作台"
    >
      {/* 中栏 Agent 对话骨架屏 */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-[#E7E9F3] bg-white px-4 sm:px-5">
          <div className="flex items-center gap-2.5">
            <AppFrameNavButtons />
            <Skeleton className="h-5 w-40 rounded-md" />
            <Skeleton className="hidden h-5 w-16 rounded-full sm:block" />
          </div>
          <Skeleton className="h-8 w-24 rounded-lg" />
        </div>

        <div className="flex-1 overflow-hidden px-4 py-8 sm:px-6">
          <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
            <div className="flex justify-end">
              <Skeleton className="h-11 w-64 rounded-2xl" />
            </div>
            <div className="flex items-start gap-3">
              <Skeleton className="size-7 shrink-0 rounded-lg" />
              <div className="flex-1 space-y-2.5 rounded-2xl border border-[#E7E9F3] bg-white p-4">
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            </div>
            <div className="flex justify-end">
              <Skeleton className="h-10 w-52 rounded-2xl" />
            </div>
            <div className="flex items-start gap-3">
              <Skeleton className="size-7 shrink-0 rounded-lg" />
              <div className="flex-1 space-y-2.5 rounded-2xl border border-[#E7E9F3] bg-white p-4">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            </div>
          </div>
        </div>

        <div className="shrink-0 px-4 pb-4 sm:px-6">
          <div className="mx-auto w-full max-w-2xl rounded-2xl border border-[#E7E9F3] bg-white p-3.5">
            <Skeleton className="h-12 w-full rounded-lg" />
            <div className="mt-3 flex items-center justify-between">
              <Skeleton className="h-5 w-32 rounded-full" />
              <Skeleton className="size-8 rounded-full" />
            </div>
          </div>
        </div>
      </div>

      {/* 右栏简历预览/源码骨架屏 */}
      <div className="hidden h-full w-[48%] max-w-[780px] min-w-[420px] flex-col border-l border-[#E7E9F3] bg-[#F6F7FB] lg:flex">
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-[#E7E9F3] bg-white px-5">
          <Skeleton className="h-8 w-40 rounded-xl" />
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-24 rounded-lg" />
            <Skeleton className="h-8 w-20 rounded-lg" />
          </div>
        </div>

        <div className="flex-1 overflow-hidden p-6">
          <div className="mx-auto h-full max-w-[740px] rounded-2xl border border-[#E7E9F3] bg-white p-8">
            <div className="flex flex-col items-center gap-2 border-b border-[#F1F2F8] pb-5">
              <Skeleton className="h-6 w-32" />
              <Skeleton className="h-3.5 w-64" />
            </div>
            <div className="mt-6 space-y-6">
              {[0, 1, 2].map((section) => (
                <div key={section} className="space-y-2.5">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-3.5 w-full" />
                  <Skeleton className="h-3.5 w-11/12" />
                  <Skeleton className="h-3.5 w-3/4" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
