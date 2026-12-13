import { eq } from 'drizzle-orm'
import { getDb } from '@/db'
import { resumeOverviews } from '@/db/schema'
import { EMPTY_OVERVIEW, parseOverview } from '@/lib/resume-overview'
import type { ResumeOverview } from '@/lib/types'

export async function loadUserResumeOverview(
  userId: string,
): Promise<ResumeOverview> {
  const db = getDb()
  const [row] = await db
    .select()
    .from(resumeOverviews)
    .where(eq(resumeOverviews.userId, userId))
    .limit(1)

  if (!row) return EMPTY_OVERVIEW
  const parsed = parseOverview(row)
  return parsed.success ? parsed.data : EMPTY_OVERVIEW
}
