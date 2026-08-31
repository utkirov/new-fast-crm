<script setup lang="ts">
definePageMeta({ title: 'nav.settings' })

const { t } = useI18n()
// Уровней накопления не будет: скидка одна — 1% от суммы заказа.
// Механизм уровней в базе остался (одна строка (0, 1)), интерфейс к нему убран.
const TAB_KEYS = ['users', 'audit'] as const
const tab = ref<typeof TAB_KEYS[number]>('users')
const TABS = computed(() => [
  { key: 'users' as const, label: t('settings.tabUsers') },
  { key: 'audit' as const, label: t('order.tabAudit') },
])
</script>

<template>
  <div>
    <div class="mb-6">
      <div class="label mb-1">{{ t('nav.groupManage') }}</div>
      <h1 class="text-2xl font-medium">{{ t('nav.settings') }}</h1>
    </div>

    <Tabs v-model:value="tab" class="mb-6">
      <TabList>
        <Tab v-for="t in TABS" :key="t.key" :value="t.key">{{ t.label }}</Tab>
      </TabList>
    </Tabs>

    <SettingsUsers v-if="tab === 'users'" />
    <SettingsAudit v-else />
  </div>
</template>
