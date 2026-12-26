'use client'

import { KeyRound } from 'lucide-react'
import { ModelConfigForm } from '@/components/settings/model-settings-tab'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { ModelConfigPublic } from '@/lib/types'

/**
 * 首页未配置模型密钥时弹出的快捷引导弹窗，
 * 让用户在当前页直接选预设、测连通并添加首个默认启用模型，避免提前创建空白废简历再跳转拦截。
 */
export function ModelConfigDialog({
  open,
  onOpenChange,
  initialConfig,
  hasPendingPrompt = false,
  onConfigured,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialConfig?: ModelConfigPublic
  hasPendingPrompt?: boolean
  onConfigured: () => void
}) {
  const hasExistingModels = (initialConfig?.items?.length ?? 0) > 0

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[16px]">
            <KeyRound className="size-4 text-[#5A6ACF]" />
            先配置模型密钥，即可开启 AI 简历对话
          </DialogTitle>
          <DialogDescription>
            {hasPendingPrompt
              ? '保存成功后将自动设为默认模型，并继续发送你刚才的提问创建简历；密钥仅加密存储在服务端。'
              : '选择常见服务商预设并填入 API Key，可先测试连通性再保存；后续可在设置中管理多个模型。'}
          </DialogDescription>
        </DialogHeader>
        <ModelConfigForm
          mode="create"
          hasExistingModels={hasExistingModels}
          defaultAsActive
          compact
          submitLabel={hasPendingPrompt ? '保存并继续创建简历' : '保存并设为默认模型'}
          onSaved={() => {
            onOpenChange(false)
            onConfigured()
          }}
        />
      </DialogContent>
    </Dialog>
  )
}
