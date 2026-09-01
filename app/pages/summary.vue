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
    <!-- Реструктура: заголовок, период и выгрузка были тремя строками
         подряд — теперь одна строка сверху, а пять вкладок отчётов встали
         вертикальной колонкой слева от содержимого, а не полосой над ним:
         отчётов пять, и в столбец их подписи читаются, не сокращаясь. -->
    <div class="mb-5 flex flex-wrap items-end justify-between gap-4">
      <div>
        <div class="label mb-1">{{ t('summary.eyebrow') }}</div>
        <h1 class="text-2xl font-medium">{{ t('nav.summary') }}</h1>
      </div>
      <div class="flex flex-wrap items-end gap-4">
        <label style="width: 160px">
          <span class="label">{{ t('summary.periodFrom') }}</span>
          <DatePicker
            :model-value="fromDate" date-format="dd.mm.yy" show-icon fluid class="mt-1"
            @update:model-value="from = toIsoDate($event as Date)"
          />
        </label>
        <label style="width: 160px">
          <span class="label">{{ t('summary.periodTo') }}</span>
          <DatePicker
            :model-value="toDate" date-format="dd.mm.yy" show-icon fluid class="mt-1"
            @update:model-value="to = toIsoDate($event as Date)"
          />
        </label>
        <Button as="a" :href="exportUrl" :label="t('summary.exportExcel')" severity="secondary" outlined />
      </div>
    </div>

    <div class="grid grid-cols-1 gap-5 lg:grid-cols-[200px_minmax(0,1fr)]">
      <!-- Кнопки, а не <Tabs orientation="vertical">: у кита в столбце
           узкая колонка вызывает свою стрелку прокрутки — тот же класс
           .nav-link, что уже красит верхнее меню, подходит без неё. -->
      <!-- Колонка на любой ширине, не только с lg: в ряд те же пять
           подписей на телефоне не помещались бы и без переноса ехали
           вбok, утаскивая всю страницу за собой. -->
      <nav class="flex flex-col gap-1">
        <button
          v-for="t in TABS" :key="t.key" type="button" class="nav-link !justify-start"
          :class="{ 'router-link-active': tab === t.key }"
          @click="tab = t.key"
        >{{ t.label }}</button>
      </nav>

      <div class="min-w-0">
        <template v-if="from && to">
          <ReportSummary v-if="tab === 'summary'" :from="from" :to="to" />
          <ReportClients v-else-if="tab === 'clients'" :from="from" :to="to" />
          <ReportManagers v-else-if="tab === 'managers'" :from="from" :to="to" />
          <ReportReferrals v-else-if="tab === 'referrals'" />
          <ReportDeviations v-else :from="from" :to="to" />
        </template>
      </div>
    </div>
  </div>
</template>
