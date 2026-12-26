'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, BookUser, Loader2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import {
  BasicsSection,
  SkillsSection,
  SummarySection,
} from '@/components/resume-overview/basics-skills-summary-sections'
import {
  EducationSection,
  ProjectSection,
  WorkSection,
} from '@/components/resume-overview/experience-sections'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/lib/api'
import { EMPTY_OVERVIEW, summarizeOverview } from '@/lib/resume-overview'
import type { ResumeOverview } from '@/lib/types'

const QUERY_KEY = ['resume-overview'] as const

export function ResumeOverviewPanel() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () => api<ResumeOverview>('/api/me/resume-overview'),
  })

  const save = useMutation({
    mutationFn: async (patch: Partial<ResumeOverview>) => {
      const current =
        queryClient.getQueryData<ResumeOverview>(QUERY_KEY) ?? EMPTY_OVERVIEW
      return api<ResumeOverview>('/api/me/resume-overview', {
        method: 'PUT',
        body: JSON.stringify({ ...current, ...patch }),
      })
    },
    onSuccess: (data) => {
      queryClient.setQueryData(QUERY_KEY, data)
      toast.success('已保存')
    },
    onError: (err) => toast.error(err.message),
  })

  const createFromOverview = useMutation({
    mutationFn: () =>
      api<{ id: string }>('/api/resumes', {
        method: 'POST',
        body: JSON.stringify({ fromOverview: true }),
      }),
    onSuccess: (data) => {
      toast.success('已从「简历概况」复制生成新简历')
      void queryClient.invalidateQueries({ queryKey: ['resumes'] })
      router.push(`/resumes/${data.id}`)
    },
    onError: (err) => toast.error(err.message),
  })

  if (query.isLoading) {
    return (
      <div className="flex flex-col gap-6" aria-label="正在加载简历概况">
        {[0, 1, 2].map((index) => (
          <section
            key={index}
            className="rounded-2xl border border-[#E7E9F3] bg-white p-6"
          >
            <Skeleton className="h-5 w-28" />
            <Skeleton className="mt-2 h-3.5 w-56" />
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Skeleton className="h-11 w-full rounded-lg" />
              <Skeleton className="h-11 w-full rounded-lg" />
            </div>
            <Skeleton className="mt-4 h-10 w-20 rounded-lg" />
          </section>
        ))}
      </div>
    )
  }
  if (query.isError || !query.data) {
    return <p className="text-sm text-[#B42318]">概况加载失败，请刷新重试。</p>
  }

  const overviewSummary = summarizeOverview(query.data)

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#5A6ACF]/25 bg-[#EEF0FF]/55 p-5 dark:border-[#6366F1]/30 dark:bg-[#1E2436]">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#5A6ACF] shadow-2xs ring-1 ring-[#5A6ACF]/15 dark:bg-[#161926] dark:text-[#A5B4FC]">
            <BookUser className="size-4.5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-[14px] font-bold text-[#14152B] dark:text-[#F1F5F9]">
              打通简历工作台：一键初始化 & 对话按需引用
            </h2>
            <p className="mt-1 text-[12.5px] leading-relaxed text-[#565A78] dark:text-[#94A3B8]">
              {overviewSummary.hasContent
                ? `已维护 ${overviewSummary.brief}。可一次性复制到新简历，或在工作台对话中点击「@简历概况」让 AI 按需挑选素材；后续修改概况不影响已创建的简历。`
                : '填写并保存下方任意模块后，即可一键复制初始化新简历，或在工作台对话中通过「@简历概况」按需调用；修改概况不会影响已创建的简历。'}
            </p>
          </div>
        </div>
        <Button
          type="button"
          disabled={
            !overviewSummary.hasContent ||
            createFromOverview.isPending ||
            save.isPending
          }
          onClick={() => createFromOverview.mutate()}
          className="h-9 shrink-0 gap-1.5 rounded-xl bg-[#5A6ACF] px-4 text-[13px] font-semibold text-white hover:bg-[#4f5dbb]"
        >
          {createFromOverview.isPending ? (
            <>
              <Loader2 className="size-3.5 animate-spin" />
              正在创建…
            </>
          ) : (
            <>
              基于概况创建新简历
              <ArrowRight className="size-3.5" />
            </>
          )}
        </Button>
      </section>

      <BasicsSection
        initial={query.data.basics}
        saving={save.isPending}
        onSave={(basics) => save.mutate({ basics })}
      />
      <WorkSection
        initial={query.data.work}
        saving={save.isPending}
        onSave={(work) => save.mutate({ work })}
      />
      <ProjectSection
        initial={query.data.projects}
        saving={save.isPending}
        onSave={(projects) => save.mutate({ projects })}
      />
      <EducationSection
        initial={query.data.education}
        saving={save.isPending}
        onSave={(education) => save.mutate({ education })}
      />
      <SkillsSection
        initial={query.data.skills}
        saving={save.isPending}
        onSave={(skills) => save.mutate({ skills })}
      />
      <SummarySection
        initial={query.data.summary}
        saving={save.isPending}
        onSave={(summary) => save.mutate({ summary })}
      />
    </div>
  )
}
