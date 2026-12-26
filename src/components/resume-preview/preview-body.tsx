'use client'

import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { SectionHoverActions } from '@/components/inline-ask-toolbar'
import { NAMED_SECTIONS, type TemplateId } from '@/lib/constants'
import type { SectionCopilotAction } from '@/lib/resume-copilot'
import { PREAMBLE_TARGET, parseResumeBody } from '@/lib/resume-sections'

function Md({ children }: { children: string }) {
  return (
    <div className="preview-md text-[#14152B]">
      <Markdown remarkPlugins={[remarkGfm]}>{children}</Markdown>
    </div>
  )
}

function Section({
  title,
  children,
  compactActions = false,
  copilotEnabled = false,
  copilotDisabled = false,
  onSectionAction,
}: {
  title: string
  children?: string
  compactActions?: boolean
  copilotEnabled?: boolean
  copilotDisabled?: boolean
  onSectionAction?: (
    sectionTitle: string,
    action: SectionCopilotAction,
  ) => void
}) {
  if (!children?.trim()) return null
  return (
    <section
      data-section-title={title}
      className="preview-section group/section relative rounded-xl transition-colors"
    >
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5 border-b border-[#E7E9F3] pb-1">
        <h2 className="preview-section-heading font-bold tracking-wide">
          {title}
        </h2>
        {copilotEnabled && onSectionAction ? (
          <SectionHoverActions
            sectionTitle={title}
            compact={compactActions}
            disabled={copilotDisabled}
            onSelectAction={onSectionAction}
            className="opacity-0 transition-opacity duration-150 group-hover/section:opacity-100 focus-within:opacity-100"
          />
        ) : null}
      </div>
      <Md>{children}</Md>
    </section>
  )
}

function HeaderBlock({ preamble }: { preamble: string }) {
  if (!preamble.trim()) return null
  return (
    <header
      data-section-title={PREAMBLE_TARGET}
      className="mb-5 border-b border-[#F1F2F8] pb-4 text-center"
    >
      <Md>{preamble}</Md>
    </header>
  )
}

export function PreviewBody({
  body,
  templateId,
  copilotEnabled,
  copilotDisabled,
  onSectionAction,
}: {
  body: string
  templateId: TemplateId
  copilotEnabled: boolean
  copilotDisabled: boolean
  onSectionAction?: (
    sectionTitle: string,
    action: SectionCopilotAction,
  ) => void
}) {
  const parsed = parseResumeBody(body)
  const extras = parsed.unrecognized.map((item) => (
    <Section
      key={item.title}
      title={item.title}
      copilotEnabled={copilotEnabled}
      copilotDisabled={copilotDisabled}
      onSectionAction={onSectionAction}
    >
      {item.body}
    </Section>
  ))

  if (templateId === 'double') {
    return (
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-[1fr_170px]">
        <div>
          <HeaderBlock preamble={parsed.preamble} />
          <Section
            title="个人总结"
            copilotEnabled={copilotEnabled}
            copilotDisabled={copilotDisabled}
            onSectionAction={onSectionAction}
          >
            {parsed.named['个人总结']}
          </Section>
          <Section
            title="工作经历"
            copilotEnabled={copilotEnabled}
            copilotDisabled={copilotDisabled}
            onSectionAction={onSectionAction}
          >
            {parsed.named['工作经历']}
          </Section>
          <Section
            title="教育经历"
            copilotEnabled={copilotEnabled}
            copilotDisabled={copilotDisabled}
            onSectionAction={onSectionAction}
          >
            {parsed.named['教育经历']}
          </Section>
          <Section
            title="项目经历"
            copilotEnabled={copilotEnabled}
            copilotDisabled={copilotDisabled}
            onSectionAction={onSectionAction}
          >
            {parsed.named['项目经历']}
          </Section>
          {extras}
        </div>
        <aside className="border-t border-[#E7E9F3] pt-4 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-4">
          <Section
            title="技能"
            compactActions
            copilotEnabled={copilotEnabled}
            copilotDisabled={copilotDisabled}
            onSectionAction={onSectionAction}
          >
            {parsed.named['技能']}
          </Section>
        </aside>
      </div>
    )
  }

  return (
    <div>
      <HeaderBlock preamble={parsed.preamble} />
      {NAMED_SECTIONS.map((name) => (
        <Section
          key={name}
          title={name}
          copilotEnabled={copilotEnabled}
          copilotDisabled={copilotDisabled}
          onSectionAction={onSectionAction}
        >
          {parsed.named[name]}
        </Section>
      ))}
      {extras}
    </div>
  )
}
