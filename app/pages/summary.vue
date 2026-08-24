<script setup lang="ts">
definePageMeta({ title: 'Сводка' })

const { data: period } = await useFetch<{ from: string, to: string }>('/api/period')
const from = ref(period.value?.from ?? '')
const to = ref(period.value?.to ?? '')

const TABS = [
  { key: 'summary', label: 'Сводка' },
  { key: 'clients', label: 'По клиентам' },
  { key: 'deviations', label: 'Отклонения цен' },
] as const
const tab = ref<typeof TABS[number]['key']>('summary')

const exportUrl = computed(() =>
  `/api/reports/export?report=${tab.value}&from=${from.value}&to=${to.value}`)
</script>

<template>
  <div>
    <div class="mb-6 flex items-end justify-between gap-4">
      <div>
        <div class="label mb-1">Отчёты</div>
        <h1 class="text-2xl font-medium">Сводка</h1>
      </div>
      <a :href="exportUrl" class="btn-ghost">Выгрузить в Excel</a>
    </div>

    <div class="mb-6 flex flex-wrap items-end gap-4">
      <label style="width: 170px">
        <span class="label">Период с</span>
        <input v-model="from" type="date" class="input mt-1">
      </label>
      <label style="width: 170px">
        <span class="label">по</span>
        <input v-model="to" type="date" class="input mt-1">
      </label>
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

    <template v-if="from && to">
      <ReportSummary v-if="tab === 'summary'" :from="from" :to="to" />
      <ReportClients v-else-if="tab === 'clients'" :from="from" :to="to" />
      <ReportDeviations v-else :from="from" :to="to" />
    </template>
  </div>
</template>
