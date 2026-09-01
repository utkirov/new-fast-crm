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
    <!-- Реструктура: два раздела настроек — не полоса вкладок во всю
         ширину, а переключатель рядом с заголовком, как вид доска/список
         у заказов: та же по смыслу пара, тот же контрол. -->
    <div class="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <div class="label mb-1">{{ t('nav.groupManage') }}</div>
        <h1 class="text-2xl font-medium">{{ t('nav.settings') }}</h1>
      </div>
      <SelectButton
        v-model="tab" :options="TABS" option-label="label" option-value="key" :allow-empty="false"
      />
    </div>

    <SettingsUsers v-if="tab === 'users'" />
    <SettingsAudit v-else />
  </div>
</template>
