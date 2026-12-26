'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  PlugZap,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/lib/api'
import {
  MODEL_PROVIDER_PRESETS,
  findPresetByBaseUrl,
  type ModelProviderPreset,
} from '@/lib/model-presets'
import type { ModelConfigItem, ModelConfigPublic } from '@/lib/types'
import { cn } from '@/lib/utils'

const modelSchema = z.object({
  label: z.string().max(40, '名称最多 40 个字').optional(),
  apiKey: z.string().optional(),
  baseUrl: z.string().optional(),
  modelName: z.string().min(1, '模型名必填'),
})

type ModelValues = z.infer<typeof modelSchema>

type TestStatus =
  | { state: 'idle' }
  | { state: 'ok'; latencyMs: number; modelName: string }
  | { state: 'error'; message: string }

type CardTestStatus =
  | { state: 'testing' }
  | { state: 'ok'; latencyMs: number }
  | { state: 'error'; message: string }

const PRESET_LABEL_SET = new Set<string>(MODEL_PROVIDER_PRESETS.map((p) => p.label))

function getModelDisplayName(item: ModelConfigItem): string {
  const custom = item.label.trim()
  if (custom) return custom
  const preset = findPresetByBaseUrl(item.baseUrl)
  if (preset) return preset.label
  return item.modelName
}

/**
 * 可复用的 BYOK 模型新增/编辑表单：
 * 集成主流服务商快捷预设、推荐模型快选、密钥显隐切换以及保存前连通性测试。
 * 同时用于设置页多模型管理（新增/编辑）与首页未配置模型引导弹窗。
 */
export function ModelConfigForm({
  mode = 'create',
  editingItem,
  hasExistingModels = false,
  defaultAsActive = true,
  submitLabel,
  onSaved,
  onCancel,
  compact = false,
}: {
  mode?: 'create' | 'edit'
  editingItem?: ModelConfigItem | null
  hasExistingModels?: boolean
  defaultAsActive?: boolean
  submitLabel?: string
  onSaved?: () => void
  onCancel?: () => void
  compact?: boolean
}) {
  const queryClient = useQueryClient()
  const isEdit = mode === 'edit' && Boolean(editingItem)
  const [showKey, setShowKey] = useState(false)
  const [setAsDefault, setSetAsDefault] = useState(defaultAsActive)
  const [testStatus, setTestStatus] = useState<TestStatus>({ state: 'idle' })

  const idPrefix = compact ? 'modal' : isEdit ? `edit-${editingItem?.id}` : 'create'

  const modelForm = useForm<ModelValues>({
    resolver: zodResolver(modelSchema),
    defaultValues: {
      label: editingItem?.label ?? '',
      apiKey: '',
      baseUrl: editingItem?.baseUrl ?? '',
      modelName: editingItem?.modelName ?? '',
    },
  })

  const watchedBaseUrl = useWatch({ control: modelForm.control, name: 'baseUrl' }) ?? ''
  const watchedModelName = useWatch({ control: modelForm.control, name: 'modelName' }) ?? ''
  const watchedApiKey = useWatch({ control: modelForm.control, name: 'apiKey' }) ?? ''
  const activePreset = findPresetByBaseUrl(watchedBaseUrl)

  const saveModel = useMutation({
    mutationFn: (values: ModelValues) => {
      if (isEdit && editingItem) {
        return api<ModelConfigPublic & { ok: true }>(
          `/api/me/model-config/${editingItem.id}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              label: values.label?.trim() ?? '',
              apiKey: values.apiKey?.trim() || undefined,
              baseUrl: values.baseUrl?.trim() ?? '',
              modelName: values.modelName.trim(),
            }),
          },
        )
      }
      return api<ModelConfigPublic & { ok: true; id: string }>(
        '/api/me/model-config',
        {
          method: 'POST',
          body: JSON.stringify({
            label: values.label?.trim() ?? '',
            apiKey: values.apiKey?.trim(),
            baseUrl: values.baseUrl?.trim() || undefined,
            modelName: values.modelName.trim(),
            // 首个模型由后端自动设为默认；添加多个模型时按用户勾选项决定是否切换默认
            isDefault: !hasExistingModels || setAsDefault,
          }),
        },
      )
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['model-config'] })
      modelForm.setValue('apiKey', '')
      toast.success(isEdit ? '模型配置已更新' : '模型配置已添加')
      onSaved?.()
    },
    onError: (err) => toast.error(err.message),
  })

  const testConnection = useMutation({
    mutationFn: (values: ModelValues) =>
      api<{ ok: true; latencyMs: number; modelName: string }>(
        '/api/me/model-config/test',
        {
          method: 'POST',
          body: JSON.stringify({
            configId: isEdit ? editingItem?.id : undefined,
            apiKey: values.apiKey?.trim() || undefined,
            baseUrl: values.baseUrl?.trim() || undefined,
            modelName: values.modelName.trim(),
          }),
        },
      ),
    onMutate: () => setTestStatus({ state: 'idle' }),
    onSuccess: (data) => {
      setTestStatus({
        state: 'ok',
        latencyMs: data.latencyMs,
        modelName: data.modelName,
      })
      toast.success(`连接成功（${data.latencyMs}ms）`)
    },
    onError: (err) => {
      setTestStatus({ state: 'error', message: err.message })
    },
  })

  function applyPreset(preset: ModelProviderPreset) {
    const currentLabel = modelForm.getValues('label')?.trim() ?? ''
    if (!currentLabel || PRESET_LABEL_SET.has(currentLabel)) {
      modelForm.setValue('label', preset.label, { shouldDirty: true })
    }
    modelForm.setValue('baseUrl', preset.baseUrl, { shouldDirty: true })
    modelForm.setValue('modelName', preset.defaultModel, {
      shouldDirty: true,
      shouldValidate: true,
    })
    setTestStatus({ state: 'idle' })
  }

  function handleTest() {
    const values = modelForm.getValues()
    if (!values.modelName.trim()) {
      modelForm.setError('modelName', { message: '请先填写或选择模型名' })
      return
    }
    if (!values.apiKey?.trim() && !isEdit) {
      toast.warning('请先填写 API Key 后再测试连接')
      return
    }
    testConnection.mutate(values)
  }

  function handleSubmit(values: ModelValues) {
    if (!isEdit && !values.apiKey?.trim()) {
      modelForm.setError('apiKey', { message: 'API Key 必填' })
      return
    }
    saveModel.mutate(values)
  }

  const canTest =
    !testConnection.isPending &&
    !saveModel.isPending &&
    watchedModelName.trim().length > 0 &&
    (watchedApiKey.trim().length > 0 || isEdit)

  const resolvedSubmitLabel =
    submitLabel ?? (isEdit ? '保存修改' : '添加模型配置')

  return (
    <form
      className={cn(compact ? 'space-y-3.5' : 'space-y-4')}
      onSubmit={modelForm.handleSubmit(handleSubmit)}
    >
      {/* 快捷服务商预设 */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Label className="text-[12.5px] font-semibold text-[#14152B] dark:text-[#F1F5F9]">
            快捷预设（一键填充接口地址与推荐模型）
          </Label>
          {activePreset ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#EEF0FF] px-2 py-0.5 text-[10.5px] font-semibold text-[#5A6ACF]">
              <Sparkles className="size-3" />
              {activePreset.label}
            </span>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {MODEL_PROVIDER_PRESETS.map((preset) => {
            const selected = activePreset?.id === preset.id
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset)}
                className={cn(
                  'rounded-full border px-3 py-1 text-[12px] font-medium transition-colors',
                  selected
                    ? 'border-[#5A6ACF]/50 bg-[#EEF0FF] font-semibold text-[#5A6ACF]'
                    : 'border-[#E7E9F3] bg-[#FAFBFF] text-[#565A78] hover:border-[#5A6ACF]/35 hover:bg-[#EEF0FF]/60 hover:text-[#5A6ACF]',
                )}
              >
                {preset.label}
              </button>
            )
          })}
        </div>
        {activePreset ? (
          <p className="text-[11.5px] text-[#8C8FA8]">{activePreset.hint}</p>
        ) : null}
      </div>

      {/* 配置名称（用于多模型区分） */}
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-label`}>配置名称（可选，便于区分多组模型）</Label>
        <Input
          id={`${idPrefix}-label`}
          className="h-10"
          maxLength={40}
          placeholder={
            activePreset ? `例如：${activePreset.label} 主力` : '例如：DeepSeek 主力 / GPT 备用'
          }
          {...modelForm.register('label')}
        />
        {modelForm.formState.errors.label ? (
          <p className="text-[12px] text-[#B42318]">
            {modelForm.formState.errors.label.message}
          </p>
        ) : null}
      </div>

      {/* API Key */}
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-apiKey`}>API 密钥</Label>
        <div className="relative">
          <Input
            id={`${idPrefix}-apiKey`}
            type={showKey ? 'text' : 'password'}
            className="h-10 pr-10"
            placeholder={
              isEdit
                ? '已加密保存（留空则保持原密钥）'
                : (activePreset?.keyPlaceholder ?? 'sk-...')
            }
            autoComplete="off"
            {...modelForm.register('apiKey', {
              onChange: () => {
                modelForm.clearErrors('apiKey')
                setTestStatus({ state: 'idle' })
              },
            })}
          />
          <button
            type="button"
            aria-label={showKey ? '隐藏密钥' : '显示密钥'}
            title={showKey ? '隐藏密钥' : '显示密钥'}
            onClick={() => setShowKey((prev) => !prev)}
            className="absolute inset-y-0 right-1 flex w-9 items-center justify-center rounded-md text-[#8C8FA8] transition-colors hover:text-[#14152B]"
          >
            {showKey ? (
              <EyeOff className="size-4" />
            ) : (
              <Eye className="size-4" />
            )}
          </button>
        </div>
        {modelForm.formState.errors.apiKey ? (
          <p className="text-[12px] text-[#B42318]">
            {modelForm.formState.errors.apiKey.message}
          </p>
        ) : null}
      </div>

      {/* Base URL */}
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-baseUrl`}>
          接口地址（OpenAI 兼容，可选）
        </Label>
        <Input
          id={`${idPrefix}-baseUrl`}
          className="h-10 font-mono text-[13px]"
          placeholder="https://api.openai.com/v1"
          {...modelForm.register('baseUrl', {
            onChange: () => setTestStatus({ state: 'idle' }),
          })}
        />
      </div>

      {/* Model Name + 快选 */}
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-modelName`}>模型名</Label>
        <Input
          id={`${idPrefix}-modelName`}
          className="h-10 font-mono text-[13px]"
          placeholder="gpt-4.1-mini"
          {...modelForm.register('modelName', {
            onChange: () => setTestStatus({ state: 'idle' }),
          })}
        />
        {modelForm.formState.errors.modelName ? (
          <p className="text-[12px] text-[#B42318]">
            {modelForm.formState.errors.modelName.message}
          </p>
        ) : null}
        {activePreset && activePreset.suggestedModels.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span className="text-[11px] text-[#8C8FA8]">推荐：</span>
            {activePreset.suggestedModels.map((model) => {
              const selected = watchedModelName.trim() === model
              return (
                <button
                  key={model}
                  type="button"
                  onClick={() => {
                    modelForm.setValue('modelName', model, {
                      shouldDirty: true,
                      shouldValidate: true,
                    })
                    setTestStatus({ state: 'idle' })
                  }}
                  className={cn(
                    'rounded-md border px-2 py-0.5 font-mono text-[11px] transition-colors',
                    selected
                      ? 'border-[#5A6ACF]/45 bg-[#EEF0FF] font-semibold text-[#5A6ACF]'
                      : 'border-[#E7E9F3] bg-white text-[#565A78] hover:border-[#5A6ACF]/35 hover:text-[#5A6ACF]',
                  )}
                >
                  {model}
                </button>
              )
            })}
          </div>
        ) : null}
      </div>

      {/* 新增第 2 个及以上模型时，允许用户选择是否立即切换为唯一默认启用 */}
      {!isEdit && hasExistingModels ? (
        <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#E7E9F3] bg-[#FAFBFF] px-3 py-2.5 text-[12.5px] text-[#333856] select-none">
          <input
            type="checkbox"
            checked={setAsDefault}
            onChange={(e) => setSetAsDefault(e.target.checked)}
            className="size-4 rounded border-[#CBD5E1] accent-[#5A6ACF]"
          />
          <span>保存后立即设为默认启用（同时取消其它模型的默认状态）</span>
        </label>
      ) : null}

      {/* 连通性测试结果反馈 */}
      {testStatus.state === 'ok' ? (
        <div className="flex items-center gap-2 rounded-xl border border-[#A6F4C5] bg-[#ECFDF3] px-3 py-2 text-[12.5px] text-[#027A48] dark:border-[#166534] dark:bg-[#052E16] dark:text-[#86EFAC]">
          <CheckCircle2 className="size-4 shrink-0" />
          <span>
            连接成功：模型 <strong>{testStatus.modelName}</strong> 可用（耗时{' '}
            {testStatus.latencyMs}ms）
          </span>
        </div>
      ) : testStatus.state === 'error' ? (
        <div className="flex items-start gap-2 rounded-xl border border-[#FECDCA] bg-[#FEF3F2] px-3 py-2 text-[12.5px] text-[#B42318] dark:border-[#7F1D1D] dark:bg-[#450A0A]/50 dark:text-[#FCA5A5]">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span className="break-words">{testStatus.message}</span>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            disabled={!canTest}
            onClick={handleTest}
            className="h-10 gap-1.5 bg-white px-4"
          >
            {testConnection.isPending ? (
              <>
                <Loader2 className="size-4 animate-spin text-[#5A6ACF]" />
                测试中…
              </>
            ) : (
              <>
                <PlugZap className="size-4 text-[#5A6ACF]" />
                测试连通性
              </>
            )}
          </Button>

          <Button
            type="submit"
            className="h-10 bg-[#5A6ACF] px-5 hover:bg-[#4f5dbb]"
            disabled={saveModel.isPending || testConnection.isPending}
          >
            {saveModel.isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                保存中…
              </>
            ) : (
              resolvedSubmitLabel
            )}
          </Button>
        </div>

        {onCancel ? (
          <Button
            type="button"
            variant="ghost"
            className="h-10 text-[#565A78]"
            onClick={onCancel}
            disabled={saveModel.isPending}
          >
            取消
          </Button>
        ) : null}
      </div>
    </form>
  )
}

export function ModelSettingsTab() {
  const queryClient = useQueryClient()
  const [editorState, setEditorState] = useState<
    null | { mode: 'create' } | { mode: 'edit'; item: ModelConfigItem }
  >(null)
  const [deletingItem, setDeletingItem] = useState<ModelConfigItem | null>(null)
  const [switchingId, setSwitchingId] = useState<string | null>(null)
  const [cardTests, setCardTests] = useState<Record<string, CardTestStatus>>({})

  const config = useQuery({
    queryKey: ['model-config'],
    queryFn: () => api<ModelConfigPublic>('/api/me/model-config'),
  })

  const items = config.data?.items ?? []

  const setDefaultMutation = useMutation({
    mutationFn: (item: ModelConfigItem) =>
      api<ModelConfigPublic & { ok: true }>(`/api/me/model-config/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isDefault: true }),
      }),
    onMutate: (item) => setSwitchingId(item.id),
    onSuccess: (data, item) => {
      queryClient.setQueryData<ModelConfigPublic>(['model-config'], {
        configured: data.configured,
        activeId: data.activeId,
        baseUrl: data.baseUrl,
        modelName: data.modelName,
        items: data.items,
      })
      toast.success(`已将「${getModelDisplayName(item)}」设为默认启用`)
    },
    onError: (err) => toast.error(err.message),
    onSettled: () => setSwitchingId(null),
  })

  const deleteMutation = useMutation({
    mutationFn: (item: ModelConfigItem) =>
      api<ModelConfigPublic & { ok: true; promotedId: string | null }>(
        `/api/me/model-config/${item.id}`,
        { method: 'DELETE' },
      ),
    onSuccess: (data, item) => {
      queryClient.setQueryData<ModelConfigPublic>(['model-config'], {
        configured: data.configured,
        activeId: data.activeId,
        baseUrl: data.baseUrl,
        modelName: data.modelName,
        items: data.items,
      })
      setDeletingItem(null)
      if (data.promotedId) {
        const promoted = data.items.find((entry) => entry.id === data.promotedId)
        toast.success(
          promoted
            ? `已删除「${getModelDisplayName(item)}」，自动切换默认模型为「${getModelDisplayName(promoted)}」`
            : `已删除「${getModelDisplayName(item)}」`,
        )
      } else {
        toast.success(`已删除「${getModelDisplayName(item)}」`)
      }
    },
    onError: (err) => toast.error(err.message),
  })

  async function handleCardTest(item: ModelConfigItem) {
    setCardTests((prev) => ({ ...prev, [item.id]: { state: 'testing' } }))
    try {
      const res = await api<{ ok: true; latencyMs: number; modelName: string }>(
        '/api/me/model-config/test',
        {
          method: 'POST',
          body: JSON.stringify({
            configId: item.id,
            modelName: item.modelName,
            baseUrl: item.baseUrl || undefined,
          }),
        },
      )
      setCardTests((prev) => ({
        ...prev,
        [item.id]: { state: 'ok', latencyMs: res.latencyMs },
      }))
      toast.success(`「${getModelDisplayName(item)}」连通正常（${res.latencyMs}ms）`)
    } catch (err) {
      const message = err instanceof Error ? err.message : '连接测试失败'
      setCardTests((prev) => ({
        ...prev,
        [item.id]: { state: 'error', message },
      }))
    }
  }

  return (
    <section className="rounded-2xl border border-[#E7E9F3] bg-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[15px] font-bold">模型配置</h2>
            {items.length > 0 ? (
              <span className="inline-flex items-center rounded-full bg-[#EEF0FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#5A6ACF]">
                已配置 {items.length} 个 · 仅 1 个默认启用
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-[13px] text-[#8C8FA8]">
            {items.length > 0
              ? '支持保存多组 OpenAI 兼容模型密钥（服务端加密存储），同一时间仅启用 1 个默认模型用于简历对话与 JD 诊断。'
              : '未配置。导入和导出仍可用，开启 AI 对话需先添加至少一个模型配置。'}
          </p>
        </div>

        {items.length > 0 ? (
          <Button
            type="button"
            onClick={() => setEditorState({ mode: 'create' })}
            className="h-9 gap-1.5 bg-[#5A6ACF] px-3.5 text-[13px] hover:bg-[#4f5dbb]"
          >
            <Plus className="size-4" />
            添加模型
          </Button>
        ) : null}
      </div>

      {config.isLoading ? (
        <div className="mt-5 space-y-3">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="rounded-xl border border-[#E7E9F3] p-4 space-y-2.5"
            >
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3.5 w-72" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="mt-5">
          <ModelConfigForm
            mode="create"
            hasExistingModels={false}
            defaultAsActive
            submitLabel="保存并设为默认模型"
          />
        </div>
      ) : (
        <div className="mt-5 space-y-3">
          {items.map((item) => {
            const displayName = getModelDisplayName(item)
            const matchedPreset = findPresetByBaseUrl(item.baseUrl)
            const testInfo = cardTests[item.id]
            const isTesting = testInfo?.state === 'testing'
            const isSwitching = switchingId === item.id

            return (
              <div
                key={item.id}
                className={cn(
                  'rounded-xl border p-4 transition-colors',
                  item.isDefault
                    ? 'border-[#5A6ACF]/45 bg-[#FAFBFF] shadow-[0_1px_4px_rgba(90,106,207,.08)]'
                    : 'border-[#E7E9F3] bg-white hover:border-[#D5D9EC]',
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-[14px] font-semibold text-[#14152B]">
                        {displayName}
                      </span>
                      {matchedPreset && matchedPreset.label !== displayName ? (
                        <span className="rounded-full bg-[#F4F5FA] px-2 py-0.5 text-[11px] font-medium text-[#565A78]">
                          {matchedPreset.label}
                        </span>
                      ) : null}
                      {item.isDefault ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#A6F4C5] bg-[#ECFDF3] px-2 py-0.5 text-[11px] font-semibold text-[#027A48]">
                          <CheckCircle2 className="size-3" />
                          默认启用
                        </span>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px]">
                      <code className="rounded-md bg-[#F2F4FA] px-2 py-0.5 font-mono text-[11.5px] text-[#333856]">
                        {item.modelName}
                      </code>
                      <span
                        className="max-w-full truncate font-mono text-[11.5px] text-[#8C8FA8]"
                        title={item.baseUrl || 'OpenAI 官方默认接口地址'}
                      >
                        {item.baseUrl || 'OpenAI 官方默认地址'}
                      </span>
                    </div>
                  </div>

                  {/* 单项操作按钮 */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {!item.isDefault ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isSwitching || setDefaultMutation.isPending}
                        onClick={() => setDefaultMutation.mutate(item)}
                        className="h-8 border-[#5A6ACF]/35 bg-white px-2.5 text-[12px] text-[#5A6ACF] hover:bg-[#EEF0FF] hover:text-[#4f5dbb]"
                      >
                        {isSwitching ? (
                          <>
                            <Loader2 className="size-3.5 animate-spin" />
                            切换中
                          </>
                        ) : (
                          '设为默认'
                        )}
                      </Button>
                    ) : null}

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isTesting}
                      onClick={() => void handleCardTest(item)}
                      className="h-8 gap-1 bg-white px-2.5 text-[12px] text-[#565A78]"
                    >
                      {isTesting ? (
                        <Loader2 className="size-3.5 animate-spin text-[#5A6ACF]" />
                      ) : (
                        <PlugZap className="size-3.5 text-[#5A6ACF]" />
                      )}
                      测试
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setEditorState({ mode: 'edit', item })}
                      className="h-8 gap-1 bg-white px-2.5 text-[12px] text-[#565A78]"
                    >
                      <Pencil className="size-3.5" />
                      编辑
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setDeletingItem(item)}
                      className="h-8 gap-1 border-[#E7E9F3] bg-white px-2.5 text-[12px] text-[#B42318] hover:border-[#FECDCA] hover:bg-[#FEF3F2] hover:text-[#B42318]"
                    >
                      <Trash2 className="size-3.5" />
                      删除
                    </Button>
                  </div>
                </div>

                {/* 卡片内快捷连通性测试反馈 */}
                {testInfo?.state === 'ok' ? (
                  <div className="mt-3 flex items-center gap-1.5 rounded-lg border border-[#A6F4C5] bg-[#ECFDF3] px-2.5 py-1.5 text-[12px] text-[#027A48]">
                    <CheckCircle2 className="size-3.5 shrink-0" />
                    <span>连接测试通过（耗时 {testInfo.latencyMs}ms）</span>
                  </div>
                ) : testInfo?.state === 'error' ? (
                  <div className="mt-3 flex items-start gap-1.5 rounded-lg border border-[#FECDCA] bg-[#FEF3F2] px-2.5 py-1.5 text-[12px] text-[#B42318]">
                    <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
                    <span className="break-words">{testInfo.message}</span>
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>
      )}

      {/* 新增 / 编辑模型弹窗 */}
      <Dialog
        open={editorState !== null}
        onOpenChange={(open) => {
          if (!open) setEditorState(null)
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-[16px]">
              {editorState?.mode === 'edit' ? '编辑模型配置' : '添加模型配置'}
            </DialogTitle>
            <DialogDescription>
              {editorState?.mode === 'edit'
                ? '密钥留空将保持原密钥不变；修改后可先测试连通性再保存。'
                : '可添加多个服务商或模型备用，随时一键切换唯一默认启用的模型。'}
            </DialogDescription>
          </DialogHeader>
          {editorState ? (
            <ModelConfigForm
              key={
                editorState.mode === 'edit'
                  ? `edit-${editorState.item.id}`
                  : 'create-model'
              }
              mode={editorState.mode}
              editingItem={editorState.mode === 'edit' ? editorState.item : null}
              hasExistingModels={items.length > 0}
              defaultAsActive={false}
              compact
              onSaved={() => setEditorState(null)}
              onCancel={() => setEditorState(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      {/* 删除确认弹窗 */}
      <Dialog
        open={deletingItem !== null}
        onOpenChange={(open) => {
          if (!open && !deleteMutation.isPending) setDeletingItem(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-[16px]">确认删除模型配置？</DialogTitle>
            <DialogDescription className="space-y-1.5 pt-1 text-[13px]">
              {deletingItem ? (
                <>
                  <span className="block">
                    即将删除{' '}
                    <strong className="text-[#14152B]">
                      {getModelDisplayName(deletingItem)}
                    </strong>{' '}
                    （<code className="font-mono text-[12px]">{deletingItem.modelName}</code>）。
                  </span>
                  {deletingItem.isDefault && items.length > 1 ? (
                    <span className="block text-[#B54708]">
                      该配置为当前默认启用模型，删除后系统会自动启用列表中的下一个模型作为默认模型。
                    </span>
                  ) : deletingItem.isDefault ? (
                    <span className="block text-[#B42318]">
                      这是你唯一的模型配置，删除后 AI 对话与 JD 诊断需重新配置模型后方可使用。
                    </span>
                  ) : null}
                </>
              ) : null}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={deleteMutation.isPending}
              onClick={() => setDeletingItem(null)}
            >
              取消
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteMutation.isPending || !deletingItem}
              onClick={() => {
                if (deletingItem) deleteMutation.mutate(deletingItem)
              }}
            >
              {deleteMutation.isPending ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  删除中…
                </>
              ) : (
                '确认删除'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}
