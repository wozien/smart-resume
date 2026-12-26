'use client'

import { KeyRound, Palette } from 'lucide-react'
import { useRouter, useSearchParams } from 'next/navigation'
import { AppFrame } from '@/components/app-frame'
import { AppearanceSettingsTab } from '@/components/settings/appearance-settings-tab'
import { ModelSettingsTab } from '@/components/settings/model-settings-tab'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

type SettingsTab = 'appearance' | 'model'

function parseTab(raw: string | null): SettingsTab {
  if (raw === 'model') return 'model'
  return 'appearance'
}

const tabTriggerClass =
  'h-auto w-full justify-start gap-2 rounded-lg px-3.5 py-2.5 text-sm font-normal text-[#565A78] shadow-none after:hidden hover:bg-[#F6F7FB] hover:text-[#565A78] data-active:bg-[#EEF0FF] data-active:font-semibold data-active:text-[#5A6ACF] data-active:shadow-none'

export default function SettingsPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const activeTab = parseTab(searchParams.get('tab'))

  function handleTabChange(next: string) {
    const tab = parseTab(next)
    router.replace(tab === 'appearance' ? '/settings' : `/settings?tab=${tab}`)
  }

  return (
    <AppFrame title="设置">
      <div className="mx-auto max-w-5xl">
        <Tabs
          value={activeTab}
          onValueChange={handleTabChange}
          orientation="vertical"
          className="flex w-full flex-col items-start gap-4 sm:flex-row sm:gap-6"
        >
          <div className="sticky top-0 w-full shrink-0 self-start rounded-2xl border border-[#E7E9F3] bg-white p-3 sm:w-52">
            <TabsList
              variant="line"
              className="flex h-auto w-full flex-col items-stretch justify-start gap-0.5 rounded-none border-0 bg-transparent p-0"
            >
              <TabsTrigger value="appearance" className={tabTriggerClass}>
                <Palette className="size-[18px] shrink-0" />
                外观配置
              </TabsTrigger>
              <TabsTrigger value="model" className={tabTriggerClass}>
                <KeyRound className="size-[18px] shrink-0" />
                模型配置
              </TabsTrigger>
            </TabsList>
          </div>

          <div className="min-w-0 w-full flex-1 self-start">
            <TabsContent value="appearance" keepMounted className="min-w-0">
              <AppearanceSettingsTab />
            </TabsContent>

            <TabsContent value="model" keepMounted className="min-w-0">
              <ModelSettingsTab />
            </TabsContent>
          </div>
        </Tabs>
      </div>
    </AppFrame>
  )
}
