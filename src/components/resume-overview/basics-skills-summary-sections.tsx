'use client'

import { X } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import type { ResumeOverviewBasics } from '@/lib/types'
import { Field, SaveButton, SectionCard } from './overview-form-primitives'

export function BasicsSection({
  initial,
  saving,
  onSave,
}: {
  initial: ResumeOverviewBasics
  saving: boolean
  onSave: (value: ResumeOverviewBasics) => void
}) {
  const [form, setForm] = useState(initial)

  return (
    <SectionCard title="基本信息" hint="用户级联系字段，不等于各份简历的文首。">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="overview-name" label="姓名">
          <Input
            id="overview-name"
            className="h-11"
            value={form.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
          />
        </Field>
        <Field id="overview-phone" label="电话">
          <Input
            id="overview-phone"
            className="h-11"
            value={form.phone}
            onChange={(event) =>
              setForm({ ...form, phone: event.target.value })
            }
          />
        </Field>
        <Field id="overview-email" label="邮箱">
          <Input
            id="overview-email"
            className="h-11"
            value={form.email}
            onChange={(event) =>
              setForm({ ...form, email: event.target.value })
            }
          />
        </Field>
        <Field id="overview-city" label="所在地">
          <Input
            id="overview-city"
            className="h-11"
            value={form.city}
            onChange={(event) => setForm({ ...form, city: event.target.value })}
          />
        </Field>
      </div>
      <div className="mt-4">
        <SaveButton saving={saving} onClick={() => onSave(form)} />
      </div>
    </SectionCard>
  )
}

export function SkillsSection({
  initial,
  saving,
  onSave,
}: {
  initial: string[]
  saving: boolean
  onSave: (value: string[]) => void
}) {
  const [skills, setSkills] = useState(initial)
  const [draft, setDraft] = useState('')

  function addSkill() {
    const next = draft.trim()
    if (!next || skills.includes(next) || skills.length >= 50) {
      setDraft('')
      return
    }
    setSkills((current) => [...current, next])
    setDraft('')
  }

  function save() {
    const next = draft.trim()
    const merged =
      next && !skills.includes(next) && skills.length < 50
        ? [...skills, next]
        : skills
    if (next) setDraft('')
    if (merged !== skills) setSkills(merged)
    onSave(merged)
  }

  return (
    <SectionCard title="技能" hint="回车或点添加，写入一条技能。">
      <div className="flex flex-wrap gap-2">
        {skills.map((skill) => (
          <span
            key={skill}
            className="inline-flex items-center gap-1 rounded-full bg-[#EEF0FF] px-2.5 py-1 text-[13px] font-medium text-[#5A6ACF]"
          >
            {skill}
            <button
              type="button"
              className="rounded-full p-0.5 hover:bg-white/80"
              aria-label={`移除 ${skill}`}
              onClick={() =>
                setSkills((current) => current.filter((item) => item !== skill))
              }
            >
              <X className="size-3.5" />
            </button>
          </span>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Input
          className="h-11 max-w-xs"
          placeholder="例如：TypeScript"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              addSkill()
            }
          }}
        />
        <Button
          type="button"
          variant="outline"
          className="h-11 bg-white hover:bg-white"
          onClick={addSkill}
        >
          添加
        </Button>
      </div>
      <div className="mt-4">
        <SaveButton saving={saving} onClick={save} />
      </div>
    </SectionCard>
  )
}

export function SummarySection({
  initial,
  saving,
  onSave,
}: {
  initial: string
  saving: boolean
  onSave: (value: string) => void
}) {
  const [summary, setSummary] = useState(initial)

  return (
    <SectionCard title="个人总结">
      <Textarea
        id="overview-summary"
        className="min-h-32"
        value={summary}
        onChange={(event) => setSummary(event.target.value)}
      />
      <div className="mt-4">
        <SaveButton saving={saving} onClick={() => onSave(summary)} />
      </div>
    </SectionCard>
  )
}
