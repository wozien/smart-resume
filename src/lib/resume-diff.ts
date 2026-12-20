/**
 * 简历 Markdown 行级与字符级 Diff 计算引擎。
 * 采用前后缀裁剪 + LCS 动态规划生成按章节归类的变更块（Hunk），
 * 并支持用户逐块采纳或拒绝后重建最终正文。
 */
export type InlineDiffToken = {
  type: 'equal' | 'delete' | 'insert'
  text: string
}

export type DiffHunk = {
  id: string
  index: number
  section: string
  oldStartLine: number
  newStartLine: number
  removedLines: string[]
  addedLines: string[]
  removedInline: (InlineDiffToken[] | null)[]
  addedInline: (InlineDiffToken[] | null)[]
}

export type DiffSegment =
  | {
      type: 'context'
      lines: string[]
      oldStartLine: number
      newStartLine: number
    }
  | {
      type: 'hunk'
      hunk: DiffHunk
    }

export type ResumeDiffResult = {
  segments: DiffSegment[]
  hunks: DiffHunk[]
  addedCount: number
  removedCount: number
  hasChanges: boolean
}

type LineOp =
  | { type: 'equal'; text: string; oldLine: number; newLine: number }
  | { type: 'delete'; text: string; oldLine: number }
  | { type: 'insert'; text: string; newLine: number }

function toLines(text: string): string[] {
  const normalized = text.replace(/\r\n/g, '\n')
  if (normalized.length === 0) return []
  return normalized.split('\n')
}

/**
 * 使用前后公共前后缀裁剪缩小 DP 矩阵规模，再通过 LCS 计算行级增删改操作。
 */
function lcsDiffLines(oldLines: string[], newLines: string[]): LineOp[] {
  let prefix = 0
  while (
    prefix < oldLines.length &&
    prefix < newLines.length &&
    oldLines[prefix] === newLines[prefix]
  ) {
    prefix += 1
  }

  let suffix = 0
  while (
    suffix < oldLines.length - prefix &&
    suffix < newLines.length - prefix &&
    oldLines[oldLines.length - 1 - suffix] ===
      newLines[newLines.length - 1 - suffix]
  ) {
    suffix += 1
  }

  const ops: LineOp[] = []
  for (let i = 0; i < prefix; i += 1) {
    ops.push({ type: 'equal', text: oldLines[i], oldLine: i + 1, newLine: i + 1 })
  }

  const midOld = oldLines.slice(prefix, oldLines.length - suffix)
  const midNew = newLines.slice(prefix, newLines.length - suffix)
  const m = midOld.length
  const n = midNew.length

  if (m === 0) {
    for (let j = 0; j < n; j += 1) {
      ops.push({
        type: 'insert',
        text: midNew[j],
        newLine: prefix + j + 1,
      })
    }
  } else if (n === 0) {
    for (let i = 0; i < m; i += 1) {
      ops.push({
        type: 'delete',
        text: midOld[i],
        oldLine: prefix + i + 1,
      })
    }
  } else if (m * n > 250_000) {
    // 文本差异过大时退化为整块替换，防止 DP 矩阵占用过多内存与阻塞主线程
    for (let i = 0; i < m; i += 1) {
      ops.push({
        type: 'delete',
        text: midOld[i],
        oldLine: prefix + i + 1,
      })
    }
    for (let j = 0; j < n; j += 1) {
      ops.push({
        type: 'insert',
        text: midNew[j],
        newLine: prefix + j + 1,
      })
    }
  } else {
    const dp = new Uint32Array((m + 1) * (n + 1))
    const stride = n + 1
    for (let i = m - 1; i >= 0; i -= 1) {
      for (let j = n - 1; j >= 0; j -= 1) {
        if (midOld[i] === midNew[j]) {
          dp[i * stride + j] = dp[(i + 1) * stride + (j + 1)] + 1
        } else {
          const down = dp[(i + 1) * stride + j]
          const right = dp[i * stride + (j + 1)]
          dp[i * stride + j] = down >= right ? down : right
        }
      }
    }

    let i = 0
    let j = 0
    while (i < m && j < n) {
      if (midOld[i] === midNew[j]) {
        ops.push({
          type: 'equal',
          text: midOld[i],
          oldLine: prefix + i + 1,
          newLine: prefix + j + 1,
        })
        i += 1
        j += 1
      } else if (dp[(i + 1) * stride + j] >= dp[i * stride + (j + 1)]) {
        ops.push({
          type: 'delete',
          text: midOld[i],
          oldLine: prefix + i + 1,
        })
        i += 1
      } else {
        ops.push({
          type: 'insert',
          text: midNew[j],
          newLine: prefix + j + 1,
        })
        j += 1
      }
    }
    while (i < m) {
      ops.push({ type: 'delete', text: midOld[i], oldLine: prefix + i + 1 })
      i += 1
    }
    while (j < n) {
      ops.push({ type: 'insert', text: midNew[j], newLine: prefix + j + 1 })
      j += 1
    }
  }

  for (let k = 0; k < suffix; k += 1) {
    const oldIdx = oldLines.length - suffix + k
    const newIdx = newLines.length - suffix + k
    ops.push({
      type: 'equal',
      text: oldLines[oldIdx],
      oldLine: oldIdx + 1,
      newLine: newIdx + 1,
    })
  }

  return ops
}

function mergeTokens(tokens: InlineDiffToken[]): InlineDiffToken[] {
  const merged: InlineDiffToken[] = []
  for (const token of tokens) {
    if (!token.text) continue
    const last = merged[merged.length - 1]
    if (last && last.type === token.type) {
      last.text += token.text
    } else {
      merged.push({ ...token })
    }
  }
  return merged
}

/**
 * 对同一变更块中成对的删/增行计算字符级差异，用于前端高亮细微改字。
 */
function computeInlineLinePair(
  oldLine: string,
  newLine: string,
): { removed: InlineDiffToken[]; added: InlineDiffToken[] } | null {
  if (!oldLine || !newLine) return null
  const a = Array.from(oldLine)
  const b = Array.from(newLine)
  // 超长单行跳过字符级高亮，避免性能抖动
  if (a.length > 360 || b.length > 360) return null

  let prefix = 0
  while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) {
    prefix += 1
  }
  let suffix = 0
  while (
    suffix < a.length - prefix &&
    suffix < b.length - prefix &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  ) {
    suffix += 1
  }

  const midA = a.slice(prefix, a.length - suffix)
  const midB = b.slice(prefix, b.length - suffix)
  const m = midA.length
  const n = midB.length
  if (m * n > 60_000) return null

  const stride = n + 1
  const dp = new Uint16Array((m + 1) * (n + 1))
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (midA[i] === midB[j]) {
        dp[i * stride + j] = dp[(i + 1) * stride + (j + 1)] + 1
      } else {
        const down = dp[(i + 1) * stride + j]
        const right = dp[i * stride + (j + 1)]
        dp[i * stride + j] = down >= right ? down : right
      }
    }
  }

  const common = prefix + suffix + dp[0]
  const maxLen = Math.max(a.length, b.length)
  // 两行相似度过低时（<22%）不再做行内碎块对比，避免视觉噪点过大
  if (maxLen > 0 && common / maxLen < 0.22) {
    return null
  }

  const removed: InlineDiffToken[] = []
  const added: InlineDiffToken[] = []

  if (prefix > 0) {
    const text = a.slice(0, prefix).join('')
    removed.push({ type: 'equal', text })
    added.push({ type: 'equal', text })
  }

  let i = 0
  let j = 0
  while (i < m && j < n) {
    if (midA[i] === midB[j]) {
      removed.push({ type: 'equal', text: midA[i] })
      added.push({ type: 'equal', text: midB[j] })
      i += 1
      j += 1
    } else if (dp[(i + 1) * stride + j] >= dp[i * stride + (j + 1)]) {
      removed.push({ type: 'delete', text: midA[i] })
      i += 1
    } else {
      added.push({ type: 'insert', text: midB[j] })
      j += 1
    }
  }
  while (i < m) {
    removed.push({ type: 'delete', text: midA[i] })
    i += 1
  }
  while (j < n) {
    added.push({ type: 'insert', text: midB[j] })
    j += 1
  }

  if (suffix > 0) {
    const text = a.slice(a.length - suffix).join('')
    removed.push({ type: 'equal', text })
    added.push({ type: 'equal', text })
  }

  return {
    removed: mergeTokens(removed),
    added: mergeTokens(added),
  }
}

function headingFromLine(line: string): string | null {
  if (!line.startsWith('## ')) return null
  const title = line.slice(3).trim()
  return title || null
}

function detectHunkSection(
  currentSection: string,
  removedLines: string[],
  addedLines: string[],
): string {
  for (const line of addedLines) {
    const found = headingFromLine(line)
    if (found) return found
  }
  for (const line of removedLines) {
    const found = headingFromLine(line)
    if (found) return found
  }
  return currentSection
}

export function computeResumeDiff(
  baseBody: string,
  proposedBody: string,
): ResumeDiffResult {
  const oldLines = toLines(baseBody)
  const newLines = toLines(proposedBody)
  const ops = lcsDiffLines(oldLines, newLines)

  const segments: DiffSegment[] = []
  const hunks: DiffHunk[] = []
  let addedCount = 0
  let removedCount = 0
  let currentSection = '文首'
  let idx = 0

  while (idx < ops.length) {
    const op = ops[idx]
    if (op.type === 'equal') {
      const lines: string[] = []
      const oldStartLine = op.oldLine
      const newStartLine = op.newLine
      while (idx < ops.length && ops[idx].type === 'equal') {
        const eqOp = ops[idx] as Extract<LineOp, { type: 'equal' }>
        const heading = headingFromLine(eqOp.text)
        if (heading) currentSection = heading
        lines.push(eqOp.text)
        idx += 1
      }
      segments.push({ type: 'context', lines, oldStartLine, newStartLine })
      continue
    }

    const removedLines: string[] = []
    const addedLines: string[] = []
    let oldStartLine = 0
    let newStartLine = 0

    while (idx < ops.length && ops[idx].type !== 'equal') {
      const change = ops[idx]
      if (change.type === 'delete') {
        if (!oldStartLine) oldStartLine = change.oldLine
        removedLines.push(change.text)
        removedCount += 1
      } else if (change.type === 'insert') {
        if (!newStartLine) newStartLine = change.newLine
        addedLines.push(change.text)
        addedCount += 1
      }
      idx += 1
    }

    const section = detectHunkSection(currentSection, removedLines, addedLines)
    // 根据新增内容里的二级标题推进当前章节上下文，确保后续 hunk 归属准确
    for (const line of addedLines) {
      const heading = headingFromLine(line)
      if (heading) currentSection = heading
    }

    const removedInline: (InlineDiffToken[] | null)[] = removedLines.map(
      () => null,
    )
    const addedInline: (InlineDiffToken[] | null)[] = addedLines.map(() => null)
    const pairCount = Math.min(removedLines.length, addedLines.length)
    for (let p = 0; p < pairCount; p += 1) {
      const paired = computeInlineLinePair(removedLines[p], addedLines[p])
      if (paired) {
        removedInline[p] = paired.removed
        addedInline[p] = paired.added
      }
    }

    const hunkIndex = hunks.length
    const hunk: DiffHunk = {
      id: `hunk-${hunkIndex}`,
      index: hunkIndex,
      section,
      oldStartLine: oldStartLine || 1,
      newStartLine: newStartLine || 1,
      removedLines,
      addedLines,
      removedInline,
      addedInline,
    }
    hunks.push(hunk)
    segments.push({ type: 'hunk', hunk })
  }

  return {
    segments,
    hunks,
    addedCount,
    removedCount,
    hasChanges: hunks.length > 0,
  }
}

/**
 * 根据用户勾选采纳的 hunk ID 集合，将 Diff 序列重建为最终落库的 Markdown 正文。
 */
export function applyDiffDecisions(
  diff: ResumeDiffResult,
  acceptedHunkIds: ReadonlySet<string>,
): string {
  const output: string[] = []
  for (const segment of diff.segments) {
    if (segment.type === 'context') {
      output.push(...segment.lines)
    } else if (acceptedHunkIds.has(segment.hunk.id)) {
      output.push(...segment.hunk.addedLines)
    } else {
      output.push(...segment.hunk.removedLines)
    }
  }
  return output.join('\n')
}
