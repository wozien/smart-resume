/**
 * 服务端专用：从数据库读取并校验当前用户的「简历概况」。
 * 仅允许在 Route Handler 等服务端上下文调用，禁止客户端组件导入。
 */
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

  // 未填写或历史数据校验失败时兜底返回空概况，避免调用方空指针崩溃
  if (!row) return EMPTY_OVERVIEW
  const parsed = parseOverview(row)
  return parsed.success ? parsed.data : EMPTY_OVERVIEW
}
