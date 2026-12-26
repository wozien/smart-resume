'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/lib/api'
import type { ModelConfigPublic } from '@/lib/types'

const modelSchema = z.object({
  apiKey: z.string().optional(),
  baseUrl: z.string().optional(),
  modelName: z.string().min(1, '模型名必填'),
})

type ModelValues = z.infer<typeof modelSchema>

export function ModelSettingsTab() {
  const queryClient = useQueryClient()

  const config = useQuery({
    queryKey: ['model-config'],
    queryFn: () => api<ModelConfigPublic>('/api/me/model-config'),
  })

  const modelForm = useForm<ModelValues>({
    resolver: zodResolver(modelSchema),
    values: {
      apiKey: '',
      baseUrl: config.data?.baseUrl ?? '',
      modelName: config.data?.modelName ?? '',
    },
  })

  const saveModel = useMutation({
    mutationFn: (values: ModelValues) =>
      api('/api/me/model-config', {
        method: 'PUT',
        body: JSON.stringify({
          apiKey: values.apiKey?.trim() || undefined,
          baseUrl: values.baseUrl?.trim() || undefined,
          modelName: values.modelName.trim(),
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['model-config'] })
      modelForm.setValue('apiKey', '')
      toast.success('模型配置已保存')
    },
    onError: (err) => toast.error(err.message),
  })

  return (
    <section className="rounded-2xl border border-[#E7E9F3] bg-white p-6">
      <h2 className="text-[15px] font-bold">模型配置</h2>
      {config.isLoading ? (
        <div className="mt-3 space-y-4">
          <Skeleton className="h-4 w-64" />
          <div className="space-y-2">
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-11 w-full rounded-lg" />
          </div>
          <div className="space-y-2">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-11 w-full rounded-lg" />
          </div>
          <div className="space-y-2">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-11 w-full rounded-lg" />
          </div>
          <Skeleton className="h-10 w-32 rounded-lg" />
        </div>
      ) : (
        <>
          <p className="mt-1 text-[13px] text-[#8C8FA8]">
            {config.data?.configured
              ? '已配置。密钥不可回看，留空则保持原密钥。'
              : '未配置。导入和导出仍可用，对话需要先保存密钥。'}
          </p>
          <form
            className="mt-4 space-y-4"
            onSubmit={modelForm.handleSubmit((values) =>
              saveModel.mutate(values),
            )}
          >
            <div className="space-y-1.5">
              <Label htmlFor="apiKey">密钥</Label>
              <Input
                id="apiKey"
                type="password"
                className="h-11"
                placeholder={config.data?.configured ? '已配置' : 'sk-...'}
                autoComplete="off"
                {...modelForm.register('apiKey')}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="baseUrl">接口地址（可选）</Label>
              <Input
                id="baseUrl"
                className="h-11"
                placeholder="https://api.openai.com/v1"
                {...modelForm.register('baseUrl')}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="modelName">模型名</Label>
              <Input
                id="modelName"
                className="h-11"
                placeholder="gpt-4.1"
                {...modelForm.register('modelName')}
              />
              {modelForm.formState.errors.modelName ? (
                <p className="text-sm text-[#B42318]">
                  {modelForm.formState.errors.modelName.message}
                </p>
              ) : null}
            </div>
            <Button
              type="submit"
              className="h-10 bg-[#5A6ACF] hover:bg-[#4f5dbb]"
              disabled={saveModel.isPending}
            >
              {saveModel.isPending ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  保存中…
                </>
              ) : (
                '保存模型配置'
              )}
            </Button>
          </form>
        </>
      )}
    </section>
  )
}
