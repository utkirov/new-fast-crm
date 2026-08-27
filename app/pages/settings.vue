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

    <div class="mb-6 flex border-b border-rule">
      <button
        v-for="t in TABS"
        :key="t.key"
        class="label px-6 py-4 transition-colors"
        :class="tab === t.key ? '!text-ink' : 'hover:text-ink'"
        :style="tab === t.key ? { boxShadow: 'inset 0 -2px 0 var(--color-ink)' } : undefined"
        @click="tab = t.key"
      >{{ t.label }}</button>
    </div>

    <SettingsUsers v-if="tab === 'users'" />
    <SettingsAudit v-else />
  </div>
</template>
