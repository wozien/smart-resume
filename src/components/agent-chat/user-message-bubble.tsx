'use client'

import {
  BookUser,
  Check,
  Copy,
  MessageSquareQuote,
  Pencil,
} from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { parseUserMessageQuotes } from '@/lib/resume-copilot'
import { cn } from '@/lib/utils'

function summarizeInlineSnippet(text: string, maxChars = 24): string {
  const singleLine = text.replace(/\s+/g, ' ').trim()
  if (singleLine.length <= maxChars) return singleLine
  return `${singleLine.slice(0, maxChars)}...`
}

export function UserMessageBubble({
  text,
  canAct,
  onEditSubmit,
}: {
  text: string
  canAct: boolean
  onEditSubmit: (nextFullText: string) => void
}) {
  const { hasOverviewRef, quotes, quotePrefix, body } =
    parseUserMessageQuotes(text)
  const hasAttachments = hasOverviewRef || quotes.length > 0
  const [editing, setEditing] = useState(false)
  const [editDraft, setEditDraft] = useState(body || text)
  const [copied, setCopied] = useState(false)
  const [expandedQuoteIdx, setExpandedQuoteIdx] = useState<number | null>(null)

  function startEdit() {
    setEditDraft(hasAttachments ? body : text)
    setEditing(true)
  }

  function submitEdit() {
    const trimmed = editDraft.trim()
    if (!trimmed) return
    const nextFullText = hasAttachments ? `${quotePrefix}${trimmed}` : trimmed
    setEditing(false)
    onEditSubmit(nextFullText)
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(hasAttachments ? body || text : text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // clipboard unavailable
    }
  }

  if (editing) {
    return (
      <div className="w-full max-w-[88%] rounded-2xl border border-[#5A6ACF]/45 bg-white p-3 shadow-sm dark:border-[#6366F1]/50 dark:bg-[#161926]">
        {hasOverviewRef ? (
          <div className="mb-2 inline-flex items-center gap-1 rounded-full border border-[#5A6ACF]/25 bg-[#EEF0FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#5A6ACF]">
            <BookUser className="size-3" />
            <span>@简历概况</span>
          </div>
        ) : null}
        {quotes.length > 0 ? (
          <div className="mb-2 space-y-1">
            {quotes.map((quote, index) => (
              <div
                key={`${quote.header}-${index}`}
                className="rounded-lg border border-[#E7E9F3] bg-[#FAFBFF] px-2.5 py-1 text-[11.5px] text-[#565A78] dark:border-[#23283B] dark:bg-[#121521]"
              >
                <span className="font-semibold text-[#5A6ACF]">
                  {quote.header}
                </span>
                <p className="mt-0.5 line-clamp-2 font-mono text-[11px]">
                  {quote.snippet}
                </p>
              </div>
            ))}
          </div>
        ) : null}
        <textarea
          rows={3}
          value={editDraft}
          onChange={(event) => setEditDraft(event.target.value)}
          onKeyDown={(event) => {
            if (
              event.key === 'Enter' &&
              (event.metaKey || event.ctrlKey) &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault()
              submitEdit()
            } else if (event.key === 'Escape') {
              setEditing(false)
            }
          }}
          autoFocus
          className="w-full resize-none rounded-xl border border-[#E7E9F3] bg-[#FAFBFF] px-3 py-2 text-[13.5px] leading-relaxed text-[#14152B] outline-none focus:border-[#5A6ACF] dark:border-[#23283B] dark:bg-[#0F111A] dark:text-[#F1F5F9]"
        />
        <div className="mt-2 flex items-center justify-end gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setEditing(false)}
            className="h-7 rounded-lg px-2.5 text-[12px]"
          >
            取消
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!editDraft.trim()}
            onClick={submitEdit}
            className="h-7 rounded-lg bg-[#5A6ACF] px-3 text-[12px] text-white hover:bg-[#4f5dbb]"
          >
            保存并重发
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="group flex max-w-[85%] flex-col items-end">
      {!hasAttachments ? (
        <div className="rounded-2xl rounded-br-sm bg-[#5A6ACF] px-4 py-2.5 text-[14px] leading-relaxed whitespace-pre-wrap text-white shadow-xs">
          {text}
        </div>
      ) : (
        <div className="space-y-2 rounded-2xl rounded-br-sm bg-[#5A6ACF] px-4 py-2.5 text-[14px] leading-relaxed text-white shadow-xs">
          {hasOverviewRef ? (
            <div className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-white/15 px-2.5 py-0.5 text-[11.5px] font-medium text-white">
              <BookUser className="size-3 shrink-0" />
              <span>@简历概况</span>
            </div>
          ) : null}
          {quotes.length > 0 ? (
            <div className="space-y-1.5">
              {/* 发送后的多处引用采用紧凑内联芯片样式，点击任意芯片展开完整原文 */}
              <div className="flex flex-wrap items-center gap-1.5">
                {quotes.map((quote, index) => {
                  const isOpen = expandedQuoteIdx === index
                  return (
                    <button
                      key={`${quote.header}-${index}`}
                      type="button"
                      onClick={() =>
                        setExpandedQuoteIdx((curr) =>
                          curr === index ? null : index,
                        )
                      }
                      title="点击展开/收起引用原文"
                      className={cn(
                        'inline-flex max-w-full items-center gap-1 rounded-lg border px-2 py-0.5 text-left text-[11.5px] transition-colors',
                        isOpen
                          ? 'border-white/50 bg-white/25 text-white'
                          : 'border-white/20 bg-white/12 text-white/95 hover:bg-white/20',
                      )}
                    >
                      <MessageSquareQuote className="size-3 shrink-0 text-white/80" />
                      <span className="shrink-0 font-semibold">
                        {quote.header}
                      </span>
                      <span className="truncate text-white/80">
                        &ldquo;
                        {summarizeInlineSnippet(
                          quote.snippet,
                          quotes.length > 1 ? 16 : 24,
                        )}
                        &rdquo;
                      </span>
                    </button>
                  )
                })}
              </div>
              {expandedQuoteIdx !== null && quotes[expandedQuoteIdx] ? (
                <pre className="max-h-36 overflow-y-auto rounded-xl border border-white/20 bg-black/15 px-2.5 py-2 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap text-white/95">
                  {quotes[expandedQuoteIdx].snippet}
                </pre>
              ) : null}
            </div>
          ) : null}
          {body ? <div className="whitespace-pre-wrap">{body}</div> : null}
        </div>
      )}

      {canAct ? (
        <div className="mt-1 flex items-center gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[#8C8FA8] transition-colors hover:bg-white hover:text-[#14152B] dark:hover:bg-[#1E2436]"
          >
            {copied ? (
              <>
                <Check className="size-3 text-[#12B76A]" />
                已复制
              </>
            ) : (
              <>
                <Copy className="size-3" />
                复制
              </>
            )}
          </button>
          <button
            type="button"
            onClick={startEdit}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[#8C8FA8] transition-colors hover:bg-white hover:text-[#5A6ACF] dark:hover:bg-[#1E2436]"
          >
            <Pencil className="size-3" />
            编辑重发
          </button>
        </div>
      ) : null}
    </div>
  )
}
