import type { UIMessage } from 'ai'
import type {
  InterviewDimensionStatus,
  InterviewProgress,
  ResumeMessageMetadata,
} from '@/lib/types'

export const DEFAULT_INTERVIEW_PROGRESS: InterviewProgress = {
  basics: 'pending',
  experience: 'pending',
  education: 'pending',
  skills: 'pending',
}

const VALID_STATUSES = new Set<InterviewDimensionStatus>([
  'pending',
  'partial',
  'done',
  'skipped',
])

function isValidStatus(value: unknown): value is InterviewDimensionStatus {
  return typeof value === 'string' && VALID_STATUSES.has(value as InterviewDimensionStatus)
}

function normalizeProgress(candidate: unknown): InterviewProgress | null {
  if (!candidate || typeof candidate !== 'object') return null
  const obj = candidate as Record<string, unknown>
  if (
    !isValidStatus(obj.basics) &&
    !isValidStatus(obj.experience) &&
    !isValidStatus(obj.education) &&
    !isValidStatus(obj.skills)
  ) {
    return null
  }
  return {
    targetRole:
      typeof obj.targetRole === 'string' && obj.targetRole.trim()
        ? obj.targetRole.trim()
        : undefined,
    basics: isValidStatus(obj.basics) ? obj.basics : 'pending',
    experience: isValidStatus(obj.experience) ? obj.experience : 'pending',
    experienceDetail:
      typeof obj.experienceDetail === 'string' && obj.experienceDetail.trim()
        ? obj.experienceDetail.trim()
        : undefined,
    education: isValidStatus(obj.education) ? obj.education : 'pending',
    skills: isValidStatus(obj.skills) ? obj.skills : 'pending',
    currentFocus:
      typeof obj.currentFocus === 'string' && obj.currentFocus.trim()
        ? obj.currentFocus.trim()
        : undefined,
  }
}

/**
 * Extracts the most recent structured interview progress reported by the Agent
 * from either live streaming tool parts or persisted message metadata.
 */
export function extractLatestInterviewProgress(
  messages: UIMessage[],
): InterviewProgress | null {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const message = messages[i]
    if (message.role !== 'assistant') continue

    // 1. Live tool parts (newest first within the assistant turn)
    for (let j = message.parts.length - 1; j >= 0; j -= 1) {
      const part = message.parts[j] as {
        type?: unknown
        input?: unknown
        output?: { progress?: unknown }
      }
      if (part.type !== 'tool-updateInterviewProgress') continue
      const fromOutput = normalizeProgress(part.output?.progress)
      if (fromOutput) return fromOutput
      const fromInput = normalizeProgress(part.input)
      if (fromInput) return fromInput
    }

    // 2. Persisted tool parts after page reload
    const metadata = message.metadata as ResumeMessageMetadata | undefined
    if (Array.isArray(metadata?.toolParts)) {
      for (let j = metadata.toolParts.length - 1; j >= 0; j -= 1) {
        const part = metadata.toolParts[j]
        if (part.type !== 'tool-updateInterviewProgress') continue
        const fromOutput = normalizeProgress(part.output?.progress)
        if (fromOutput) return fromOutput
      }
    }
  }
  return null
}

export function countCompletedInterviewDimensions(
  progress: InterviewProgress,
): { completed: number; total: number } {
  const dims: InterviewDimensionStatus[] = [
    progress.basics,
    progress.experience,
    progress.education,
    progress.skills,
  ]
  const completed = dims.filter((s) => s === 'done' || s === 'skipped').length
  return { completed, total: dims.length }
}
