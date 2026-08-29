<script setup lang="ts">
import { toIsoDate, fromIsoDate } from '~~/shared/format'

definePageMeta({ title: 'Сводка' })

const { data: period } = await useFetch<{ from: string, to: string }>('/api/period')
const from = ref(period.value?.from ?? '')
const to = ref(period.value?.to ?? '')

const TABS = [
  { key: 'summary', label: 'Сводка' },
  { key: 'clients', label: 'По клиентам' },
  { key: 'managers', label: 'По менеджерам' },
  { key: 'deviations', label: 'Отклонения цен' },
] as const
const tab = ref<typeof TABS[number]['key']>('summary')

// DatePicker работает с Date, адрес выгрузки — со строкой ГГГГ-ММ-ДД.
const fromDate = computed(() => fromIsoDate(from.value))
const toDate = computed(() => fromIsoDate(to.value))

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
      <Button as="a" :href="exportUrl" label="Выгрузить в Excel" severity="secondary" outlined />
    </div>

    <div class="mb-6 flex flex-wrap items-end gap-4">
      <label style="width: 180px">
        <span class="label">Период с</span>
        <DatePicker
          :model-value="fromDate" date-format="dd.mm.yy" show-icon fluid class="mt-1"
          @update:model-value="from = toIsoDate($event as Date)"
        />
      </label>
      <label style="width: 180px">
        <span class="label">по</span>
        <DatePicker
          :model-value="toDate" date-format="dd.mm.yy" show-icon fluid class="mt-1"
          @update:model-value="to = toIsoDate($event as Date)"
        />
      </label>
    </div>

    <Tabs v-model:value="tab" class="mb-6">
      <TabList>
        <Tab v-for="t in TABS" :key="t.key" :value="t.key">{{ t.label }}</Tab>
      </TabList>
    </Tabs>

    <template v-if="from && to">
      <ReportSummary v-if="tab === 'summary'" :from="from" :to="to" />
      <ReportClients v-else-if="tab === 'clients'" :from="from" :to="to" />
      <ReportManagers v-else-if="tab === 'managers'" :from="from" :to="to" />
      <ReportDeviations v-else :from="from" :to="to" />
    </template>
  </div>
</template>
