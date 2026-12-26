'use client'

import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  newEducationItem,
  newProjectItem,
  newWorkItem,
} from '@/lib/resume-overview'
import type {
  ResumeOverviewEducationItem,
  ResumeOverviewProjectItem,
  ResumeOverviewWorkItem,
} from '@/lib/types'
import {
  DatePair,
  Field,
  SaveButton,
  SectionCard,
} from './overview-form-primitives'

export function WorkSection({
  initial,
  saving,
  onSave,
}: {
  initial: ResumeOverviewWorkItem[]
  saving: boolean
  onSave: (value: ResumeOverviewWorkItem[]) => void
}) {
  const [items, setItems] = useState(initial)

  function update(id: string, patch: Partial<ResumeOverviewWorkItem>) {
    setItems((current) =>
      current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    )
  }

  return (
    <SectionCard title="工作经历">
      <div className="space-y-4">
        {items.length === 0 ? (
          <p className="text-[13px] text-[#8C8FA8]">还没有工作经历。</p>
        ) : null}
        {items.map((item, index) => (
          <div
            key={item.id}
            className="space-y-4 rounded-xl border border-[#E7E9F3] bg-[#FAFBFF] p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] font-semibold text-[#565A78]">
                工作 {index + 1}
              </p>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-9"
                aria-label={`删除工作 ${index + 1}`}
                onClick={() =>
                  setItems((current) =>
                    current.filter((row) => row.id !== item.id),
                  )
                }
              >
                <Trash2 className="size-4 text-[#B42318]" />
              </Button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id={`work-company-${item.id}`} label="公司">
                <Input
                  id={`work-company-${item.id}`}
                  className="h-11 bg-white"
                  value={item.company}
                  onChange={(event) =>
                    update(item.id, { company: event.target.value })
                  }
                />
              </Field>
              <Field id={`work-title-${item.id}`} label="职位">
                <Input
                  id={`work-title-${item.id}`}
                  className="h-11 bg-white"
                  value={item.title}
                  onChange={(event) =>
                    update(item.id, { title: event.target.value })
                  }
                />
              </Field>
            </div>
            <DatePair
              startId={`work-start-${item.id}`}
              endId={`work-end-${item.id}`}
              start={item.startDate}
              end={item.endDate}
              onStart={(startDate) => update(item.id, { startDate })}
              onEnd={(endDate) => update(item.id, { endDate })}
            />
            <Field id={`work-desc-${item.id}`} label="职责描述">
              <Textarea
                id={`work-desc-${item.id}`}
                className="min-h-24 bg-white"
                value={item.description}
                onChange={(event) =>
                  update(item.id, { description: event.target.value })
                }
              />
            </Field>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-10 bg-white hover:bg-white"
            onClick={() => setItems((current) => [...current, newWorkItem()])}
          >
            <Plus />
            添加工作经历
          </Button>
          <SaveButton saving={saving} onClick={() => onSave(items)} />
        </div>
      </div>
    </SectionCard>
  )
}

export function ProjectSection({
  initial,
  saving,
  onSave,
}: {
  initial: ResumeOverviewProjectItem[]
  saving: boolean
  onSave: (value: ResumeOverviewProjectItem[]) => void
}) {
  const [items, setItems] = useState(initial)

  function update(id: string, patch: Partial<ResumeOverviewProjectItem>) {
    setItems((current) =>
      current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    )
  }

  return (
    <SectionCard title="项目经历">
      <div className="space-y-4">
        {items.length === 0 ? (
          <p className="text-[13px] text-[#8C8FA8]">还没有项目经历。</p>
        ) : null}
        {items.map((item, index) => (
          <div
            key={item.id}
            className="space-y-4 rounded-xl border border-[#E7E9F3] bg-[#FAFBFF] p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] font-semibold text-[#565A78]">
                项目 {index + 1}
              </p>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-9"
                aria-label={`删除项目 ${index + 1}`}
                onClick={() =>
                  setItems((current) =>
                    current.filter((row) => row.id !== item.id),
                  )
                }
              >
                <Trash2 className="size-4 text-[#B42318]" />
              </Button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id={`project-name-${item.id}`} label="名称">
                <Input
                  id={`project-name-${item.id}`}
                  className="h-11 bg-white"
                  value={item.name}
                  onChange={(event) =>
                    update(item.id, { name: event.target.value })
                  }
                />
              </Field>
              <Field id={`project-role-${item.id}`} label="角色">
                <Input
                  id={`project-role-${item.id}`}
                  className="h-11 bg-white"
                  value={item.role}
                  onChange={(event) =>
                    update(item.id, { role: event.target.value })
                  }
                />
              </Field>
            </div>
            <DatePair
              startId={`project-start-${item.id}`}
              endId={`project-end-${item.id}`}
              start={item.startDate}
              end={item.endDate}
              onStart={(startDate) => update(item.id, { startDate })}
              onEnd={(endDate) => update(item.id, { endDate })}
            />
            <Field id={`project-desc-${item.id}`} label="描述">
              <Textarea
                id={`project-desc-${item.id}`}
                className="min-h-24 bg-white"
                value={item.description}
                onChange={(event) =>
                  update(item.id, { description: event.target.value })
                }
              />
            </Field>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-10 bg-white hover:bg-white"
            onClick={() =>
              setItems((current) => [...current, newProjectItem()])
            }
          >
            <Plus />
            添加项目经历
          </Button>
          <SaveButton saving={saving} onClick={() => onSave(items)} />
        </div>
      </div>
    </SectionCard>
  )
}

export function EducationSection({
  initial,
  saving,
  onSave,
}: {
  initial: ResumeOverviewEducationItem[]
  saving: boolean
  onSave: (value: ResumeOverviewEducationItem[]) => void
}) {
  const [items, setItems] = useState(initial)

  function update(id: string, patch: Partial<ResumeOverviewEducationItem>) {
    setItems((current) =>
      current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    )
  }

  return (
    <SectionCard title="教育经历">
      <div className="space-y-4">
        {items.length === 0 ? (
          <p className="text-[13px] text-[#8C8FA8]">还没有教育经历。</p>
        ) : null}
        {items.map((item, index) => (
          <div
            key={item.id}
            className="space-y-4 rounded-xl border border-[#E7E9F3] bg-[#FAFBFF] p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] font-semibold text-[#565A78]">
                教育 {index + 1}
              </p>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-9"
                aria-label={`删除教育 ${index + 1}`}
                onClick={() =>
                  setItems((current) =>
                    current.filter((row) => row.id !== item.id),
                  )
                }
              >
                <Trash2 className="size-4 text-[#B42318]" />
              </Button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id={`edu-school-${item.id}`} label="学校">
                <Input
                  id={`edu-school-${item.id}`}
                  className="h-11 bg-white"
                  value={item.school}
                  onChange={(event) =>
                    update(item.id, { school: event.target.value })
                  }
                />
              </Field>
              <Field id={`edu-degree-${item.id}`} label="学历">
                <Input
                  id={`edu-degree-${item.id}`}
                  className="h-11 bg-white"
                  value={item.degree}
                  onChange={(event) =>
                    update(item.id, { degree: event.target.value })
                  }
                />
              </Field>
              <Field id={`edu-major-${item.id}`} label="专业">
                <Input
                  id={`edu-major-${item.id}`}
                  className="h-11 bg-white"
                  value={item.major}
                  onChange={(event) =>
                    update(item.id, { major: event.target.value })
                  }
                />
              </Field>
            </div>
            <DatePair
              startId={`edu-start-${item.id}`}
              endId={`edu-end-${item.id}`}
              start={item.startDate}
              end={item.endDate}
              onStart={(startDate) => update(item.id, { startDate })}
              onEnd={(endDate) => update(item.id, { endDate })}
            />
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-10 bg-white hover:bg-white"
            onClick={() =>
              setItems((current) => [...current, newEducationItem()])
            }
          >
            <Plus />
            添加教育经历
          </Button>
          <SaveButton saving={saving} onClick={() => onSave(items)} />
        </div>
      </div>
    </SectionCard>
  )
}
