'use client'

import { Loader2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { MonthPicker } from '@/components/month-picker'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'

export function SectionCard({
  title,
  hint,
  children,
}: {
  title: string
  hint?: string
  children: ReactNode
}) {
  return (
    <section className="rounded-2xl border border-[#E7E9F3] bg-white p-6">
      <h2 className="text-[15px] font-bold">{title}</h2>
      {hint ? <p className="mt-1 text-[13px] text-[#8C8FA8]">{hint}</p> : null}
      <div className="mt-4">{children}</div>
    </section>
  )
}

export function Field({
  id,
  label,
  children,
}: {
  id?: string
  label: string
  children: ReactNode
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  )
}

export function DatePair({
  startId,
  endId,
  start,
  end,
  onStart,
  onEnd,
}: {
  startId: string
  endId: string
  start: string
  end: string
  onStart: (value: string) => void
  onEnd: (value: string) => void
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field id={startId} label="开始">
        <MonthPicker
          id={startId}
          value={start}
          onChange={onStart}
          placeholder="选择月份"
        />
      </Field>
      <Field id={endId} label="结束">
        <MonthPicker
          id={endId}
          value={end}
          onChange={onEnd}
          allowPresent
          placeholder="至今"
        />
      </Field>
    </div>
  )
}

export function SaveButton({
  saving,
  onClick,
}: {
  saving: boolean
  onClick: () => void
}) {
  return (
    <Button
      type="button"
      className="h-10 bg-[#5A6ACF] hover:bg-[#4f5dbb]"
      disabled={saving}
      onClick={onClick}
    >
      {saving ? (
        <>
          <Loader2 className="size-4 animate-spin" />
          保存中…
        </>
      ) : (
        '保存'
      )}
    </Button>
  )
}
