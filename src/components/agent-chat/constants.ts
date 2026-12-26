'use client'

export const CREATE_SUGGESTIONS = [
  '请一步步采访我，帮我从零生成完整简历',
  '我是应届生，请帮我挖掘实习与课程项目亮点',
  '我有目标岗位 JD，请结合岗位要求提问并定制简历',
] as const

export const POLISH_SUGGESTIONS = [
  '通读当前简历，给出整体诊断与具体改写建议',
  '用 STAR 法则和量化指标强化我的工作与项目经历',
  '精简冗长表述，提炼更有说服力的个人总结',
] as const

export const QUOTE_QUICK_ACTIONS = [
  {
    label: 'STAR 法则强化',
    instruction:
      '请用 STAR 法则重写以上引用片段，突出行动与结果，不编造未提供的数据。',
  },
  {
    label: '精简提炼亮点',
    instruction:
      '请精简以上引用片段的冗余表述，使其更紧凑有力、重点突出。',
  },
  {
    label: '补充量化指标',
    instruction:
      '请优化以上引用片段并标出可量化的关键指标占位符（如 [X]%），同时告诉我需要补充哪些真实数据。',
  },
] as const

export const MULTI_QUOTE_QUICK_ACTION = {
  label: '统筹合并 / 统一风格',
  instruction:
    '请统筹审视以上多处引用片段，消除重复表述并统一动作动词力度与叙事风格，逐处调用 replaceResumeSnippet 生成变更提案。',
} as const

export const OVERVIEW_CREATE_ACTIONS = [
  {
    label: '基于概况起草完整简历',
    instruction:
      '请读取我的个人中心「简历概况」，帮我整理起草一份结构清晰的完整简历初稿。',
  },
  {
    label: '按目标岗位筛选概况生成',
    instruction:
      '请先读取我的「简历概况」，询问我的目标岗位后，筛选最匹配的经历为我定制简历。',
  },
] as const

export const OVERVIEW_POLISH_ACTIONS = [
  {
    label: '挑选相关项目补充',
    instruction:
      '请读取我的「简历概况」，挑选与当前简历方向最契合的项目经历润色后补充进来。',
  },
  {
    label: '核对补全遗漏经历/技能',
    instruction:
      '请对照我的「简历概况」检查当前简历是否有遗漏的重要工作经历、教育背景或技能，并给出补充建议。',
  },
] as const
