/**
 * 常见 OpenAI 兼容模型服务商快捷预设。
 * 供设置页与首页模型引导弹窗一键填充 BaseURL 与推荐模型名，降低 BYOK 配置门槛。
 */

export type ModelProviderPreset = {
  id: string
  label: string
  baseUrl: string
  defaultModel: string
  suggestedModels: readonly string[]
  keyPlaceholder: string
  hint: string
}

export const MODEL_PROVIDER_PRESETS: readonly ModelProviderPreset[] = [
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4.1-mini',
    suggestedModels: ['gpt-4.1-mini', 'gpt-4.1', 'gpt-4o-mini'],
    keyPlaceholder: 'sk-...',
    hint: '官方 OpenAI 接口，需对应 API Key。',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    suggestedModels: ['deepseek-chat', 'deepseek-reasoner'],
    keyPlaceholder: 'sk-...',
    hint: '高性价比中文能力强，推荐 deepseek-chat。',
  },
  {
    id: 'qwen',
    label: '通义千问',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    defaultModel: 'qwen-plus',
    suggestedModels: ['qwen-plus', 'qwen-max', 'qwen-turbo'],
    keyPlaceholder: 'sk-...',
    hint: '阿里云百炼 DashScope OpenAI 兼容接口。',
  },
  {
    id: 'doubao',
    label: '豆包',
    baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    defaultModel: 'doubao-1-5-pro-32k-250115',
    suggestedModels: ['doubao-1-5-pro-32k-250115', 'doubao-1-5-lite-32k-250115'],
    keyPlaceholder: '填入火山方舟 API Key',
    hint: '火山方舟兼容接口，模型名也可填接入点 ID（ep-...）。',
  },
  {
    id: 'siliconflow',
    label: '硅基流动',
    baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'deepseek-ai/DeepSeek-V3',
    suggestedModels: ['deepseek-ai/DeepSeek-V3', 'Qwen/Qwen2.5-72B-Instruct'],
    keyPlaceholder: 'sk-...',
    hint: '国内聚合多款开源模型，响应稳定。',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openai/gpt-4.1-mini',
    suggestedModels: [
      'openai/gpt-4.1-mini',
      'anthropic/claude-sonnet-4',
      'google/gemini-2.5-flash',
    ],
    keyPlaceholder: 'sk-or-v1-...',
    hint: '一套 Key 调用多家主流模型。',
  },
] as const

export function findPresetByBaseUrl(baseUrl: string): ModelProviderPreset | null {
  const normalized = baseUrl.trim().replace(/\/+$/, '').toLowerCase()
  if (!normalized) return null
  return (
    MODEL_PROVIDER_PRESETS.find(
      (preset) => preset.baseUrl.replace(/\/+$/, '').toLowerCase() === normalized,
    ) ?? null
  )
}
