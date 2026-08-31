<script setup lang="ts">
import type { ClientReportRow } from '~~/shared/types'
import { money, num, percent } from '~~/shared/format'

const { t } = useI18n()
const props = defineProps<{ from: string, to: string }>()
const { data } = await useFetch<{ rows: ClientReportRow[] }>('/api/reports/clients', {
  query: { from: computed(() => props.from), to: computed(() => props.to) },
})

const total = computed(() => (data.value?.rows ?? []).reduce((acc, r) => ({
  revenue: acc.revenue + Number(r.revenue),
  paid: acc.paid + Number(r.paid),
  debt: acc.debt + Number(r.debt),
}), { revenue: 0, paid: 0, debt: 0 }))
</script>

<template>
  <div>
    <p class="mb-4 max-w-prose text-sm text-ink70">
      {{ t('summary.clientsIntro') }}
    </p>

    <DataTable :value="data?.rows ?? []" data-key="id" sort-field="revenue" :sort-order="-1" removable-sort>
      <template #empty>
        <span class="text-ink70">{{ t('summary.clientsEmpty') }}</span>
      </template>
      <Column field="name" :header="t('common.client')" sortable>
        <template #body="{ data: r }">
          <NuxtLink :to="`/clients/${r.id}`" class="underline decoration-rule underline-offset-4 hover:decoration-ink">
            {{ r.name }}
          </NuxtLink>
        </template>
      </Column>
      <Column field="orders_count" :header="t('clients.ordersCount')" sortable style="width: 110px">
        <template #body="{ data: r }"><span class="num block">{{ num(r.orders_count) }}</span></template>
      </Column>
      <Column field="revenue" :header="t('summary.contractsTotal')" sortable style="width: 190px">
        <template #body="{ data: r }"><span class="num block">{{ money(r.revenue) }}</span></template>
      </Column>
      <Column field="paid" :header="t('summary.paid')" sortable style="width: 170px">
        <template #body="{ data: r }"><span class="num block">{{ money(r.paid) }}</span></template>
      </Column>
      <Column field="debt" :header="t('clients.debt')" sortable style="width: 170px">
        <template #body="{ data: r }">
          <span class="num block" :style="Number(r.debt) > 0 ? { color: 'var(--color-flag)' } : undefined">
            {{ money(r.debt) }}
          </span>
        </template>
      </Column>
      <Column field="accumulated" :header="t('clients.accumulated')" sortable style="width: 190px">
        <template #body="{ data: r }"><span class="num block">{{ money(r.accumulated) }}</span></template>
      </Column>
      <Column field="discount" :header="t('common.discount')" sortable style="width: 110px">
        <template #body="{ data: r }"><span class="num block">{{ percent(r.discount) }}</span></template>
      </Column>
      <ColumnGroup type="footer" v-if="data?.rows.length">
        <Row>
          <Column :footer="t('summary.total')" :colspan="2" />
          <Column :footer="money(total.revenue)" footer-class="num" />
          <Column :footer="money(total.paid)" footer-class="num" />
          <Column :footer="money(total.debt)" footer-class="num" />
          <Column :colspan="2" />
        </Row>
      </ColumnGroup>
    </DataTable>
  </div>
</template>
