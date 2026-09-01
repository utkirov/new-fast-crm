<script setup lang="ts">
import { toIsoDate, fromIsoDate } from '~~/shared/format'

definePageMeta({ title: 'nav.summary' })

const { t } = useI18n()
const { data: period } = await useFetch<{ from: string, to: string }>('/api/period')
const from = ref(period.value?.from ?? '')
const to = ref(period.value?.to ?? '')

const TAB_KEYS = ['summary', 'clients', 'managers', 'referrals', 'deviations'] as const
const tab = ref<typeof TAB_KEYS[number]>('summary')
const TABS = computed(() => [
  { key: 'summary' as const, label: t('nav.summary') },
  { key: 'clients' as const, label: t('summary.tabClients') },
  { key: 'managers' as const, label: t('summary.tabManagers') },
  { key: 'referrals' as const, label: t('summary.tabReferrals') },
  { key: 'deviations' as const, label: t('summary.tabDeviations') },
])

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
        <div class="label mb-1">{{ t('summary.eyebrow') }}</div>
        <h1 class="text-2xl font-medium">{{ t('nav.summary') }}</h1>
      </div>
      <Button as="a" :href="exportUrl" :label="t('summary.exportExcel')" severity="secondary" outlined />
    </div>

    <div class="mb-6 flex flex-wrap items-end gap-4">
      <label style="width: 180px">
        <span class="label">{{ t('summary.periodFrom') }}</span>
        <DatePicker
          :model-value="fromDate" date-format="dd.mm.yy" show-icon fluid class="mt-1"
          @update:model-value="from = toIsoDate($event as Date)"
        />
      </label>
      <label style="width: 180px">
        <span class="label">{{ t('summary.periodTo') }}</span>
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
      <ReportReferrals v-else-if="tab === 'referrals'" />
      <ReportDeviations v-else :from="from" :to="to" />
    </template>
  </div>
</template>
