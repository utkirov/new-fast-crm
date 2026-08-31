<script setup lang="ts">
import type { DeviationRow } from '~~/shared/types'
import { money, num, date } from '~~/shared/format'

const { t } = useI18n()
const props = defineProps<{ from: string, to: string }>()
const { data } = await useFetch<{ rows: DeviationRow[] }>('/api/reports/deviations', {
  query: { from: computed(() => props.from), to: computed(() => props.to) },
})

const share = (v: number | null) => (v === null ? '—' : `${num(v * 100, 1)}%`)
const totalDiff = computed(() =>
  (data.value?.rows ?? []).reduce((s, r) => s + Number(r.diff_total), 0))
</script>

<template>
  <div>
    <p class="mb-4 max-w-prose text-sm text-ink70">
      {{ t('summary.deviationsIntro') }}
    </p>

    <DataTable :value="data?.rows ?? []" data-key="id" sort-field="diff_total" :sort-order="1" removable-sort>
      <template #empty>
        <span class="text-ink70">{{ t('summary.deviationsEmpty') }}</span>
      </template>
      <Column field="number" :header="t('page.order')" sortable style="width: 160px">
        <template #body="{ data: r }">
          <NuxtLink :to="`/orders/${r.order_id}`" class="num !text-left underline decoration-rule underline-offset-4 hover:decoration-ink">
            {{ r.number }}
          </NuxtLink>
        </template>
      </Column>
      <Column field="created_at" :header="t('common.created')" sortable style="width: 130px">
        <template #body="{ data: r }"><span class="num !text-left">{{ date(r.created_at) }}</span></template>
      </Column>
      <Column field="client_name" :header="t('common.client')" sortable />
      <Column field="name_snapshot" :header="t('summary.position')" sortable />
      <Column field="qty" :header="t('summary.qty')" sortable style="width: 120px">
        <template #body="{ data: r }"><span class="num block">{{ num(r.qty, 3) }} {{ r.unit }}</span></template>
      </Column>
      <Column field="list_price" :header="t('nav.price')" sortable style="width: 140px">
        <template #body="{ data: r }"><span class="num block">{{ money(r.list_price) }}</span></template>
      </Column>
      <Column field="price" :header="t('summary.actual')" sortable style="width: 140px">
        <template #body="{ data: r }"><span class="num block">{{ money(r.price) }}</span></template>
      </Column>
      <Column field="diff_total" :header="t('summary.deviation')" sortable style="width: 160px">
        <template #body="{ data: r }">
          <span class="num block" :style="Number(r.diff_total) < 0 ? { color: 'var(--color-flag)' } : undefined">
            {{ Number(r.diff_total) > 0 ? '+' : '' }}{{ money(r.diff_total) }}
          </span>
        </template>
      </Column>
      <Column field="diff_share" :header="t('summary.share')" sortable style="width: 100px">
        <template #body="{ data: r }"><span class="num block">{{ share(r.diff_share) }}</span></template>
      </Column>
      <ColumnGroup type="footer" v-if="data?.rows.length">
        <Row>
          <Column :footer="t('summary.totalDeviation')" :colspan="7" />
          <Column :footer="(totalDiff > 0 ? '+' : '') + money(totalDiff)" footer-class="num" />
          <Column />
        </Row>
      </ColumnGroup>
    </DataTable>
  </div>
</template>
