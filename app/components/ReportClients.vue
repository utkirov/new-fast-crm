<script setup lang="ts">
import type { ClientReportRow } from '~~/shared/types'
import { money, num, percent } from '~~/shared/format'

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
      Заказы и суммы — за выбранный период. Накопление и действующая скидка —
      за всё время: накопление по определению периода не имеет.
    </p>

    <DataTable :value="data?.rows ?? []" data-key="id" sort-field="revenue" :sort-order="-1" removable-sort>
      <template #empty>
        <span class="text-ink70">За этот период заказов не было и долгов нет.</span>
      </template>
      <Column field="name" header="Клиент" sortable>
        <template #body="{ data: r }">
          <NuxtLink :to="`/clients/${r.id}`" class="underline decoration-rule underline-offset-4 hover:decoration-ink">
            {{ r.name }}
          </NuxtLink>
        </template>
      </Column>
      <Column field="orders_count" header="Заказов" sortable style="width: 110px">
        <template #body="{ data: r }"><span class="num block">{{ num(r.orders_count) }}</span></template>
      </Column>
      <Column field="revenue" header="Сумма договоров" sortable style="width: 190px">
        <template #body="{ data: r }"><span class="num block">{{ money(r.revenue) }}</span></template>
      </Column>
      <Column field="paid" header="Оплачено" sortable style="width: 170px">
        <template #body="{ data: r }"><span class="num block">{{ money(r.paid) }}</span></template>
      </Column>
      <Column field="debt" header="Долг" sortable style="width: 170px">
        <template #body="{ data: r }">
          <span class="num block" :style="Number(r.debt) > 0 ? { color: 'var(--color-flag)' } : undefined">
            {{ money(r.debt) }}
          </span>
        </template>
      </Column>
      <Column field="accumulated" header="Накоплено" sortable style="width: 190px">
        <template #body="{ data: r }"><span class="num block">{{ money(r.accumulated) }}</span></template>
      </Column>
      <Column field="discount" header="Скидка" sortable style="width: 110px">
        <template #body="{ data: r }"><span class="num block">{{ percent(r.discount) }}</span></template>
      </Column>
      <ColumnGroup type="footer" v-if="data?.rows.length">
        <Row>
          <Column footer="Итого" :colspan="2" />
          <Column :footer="money(total.revenue)" footer-class="num" />
          <Column :footer="money(total.paid)" footer-class="num" />
          <Column :footer="money(total.debt)" footer-class="num" />
          <Column :colspan="2" />
        </Row>
      </ColumnGroup>
    </DataTable>
  </div>
</template>
