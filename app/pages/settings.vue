<script setup lang="ts">
definePageMeta({ title: 'Настройки' })

// Уровней накопления не будет: скидка одна — 1% от суммы заказа.
// Механизм уровней в базе остался (одна строка (0, 1)), интерфейс к нему убран.
const TABS = [
  { key: 'users', label: 'Пользователи' },
  { key: 'audit', label: 'Журнал' },
] as const
const tab = ref<typeof TABS[number]['key']>('users')
</script>

<template>
  <div>
    <div class="mb-6">
      <div class="label mb-1">Управление</div>
      <h1 class="text-2xl font-medium">Настройки</h1>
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
