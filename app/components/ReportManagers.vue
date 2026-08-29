<script setup lang="ts">
import type { ManagerReportRow } from '~~/shared/types'
import { money, num } from '~~/shared/format'

const props = defineProps<{ from: string, to: string }>()
const { data } = await useFetch<{ rows: ManagerReportRow[] }>('/api/reports/managers', {
  query: { from: computed(() => props.from), to: computed(() => props.to) },
})

const total = computed(() => (data.value?.rows ?? []).reduce((acc, r) => ({
  orders: acc.orders + Number(r.orders_count),
  revenue: acc.revenue + Number(r.revenue),
  profit: acc.profit + Number(r.profit),
}), { orders: 0, revenue: 0, profit: 0 }))
</script>

<template>
  <div>
    <p class="mb-4 max-w-prose text-sm text-ink70">
      Кто из менеджеров сколько заказов создал и на какую сумму — за выбранный
      период, по дате создания заказа. Менеджер без единого заказа за период
      тоже в списке — это тоже ответ на вопрос «кто и сколько сделал».
    </p>

    <DataTable :value="data?.rows ?? []" data-key="id" sort-field="revenue" :sort-order="-1" removable-sort>
      <template #empty>
        <span class="text-ink70">Менеджеров в системе пока нет.</span>
      </template>
      <Column field="name" header="Менеджер" sortable />
      <Column field="orders_count" header="Заказов" sortable style="width: 110px">
        <template #body="{ data: r }"><span class="num block">{{ num(r.orders_count) }}</span></template>
      </Column>
      <Column field="revenue" header="Сумма договоров" sortable style="width: 190px">
        <template #body="{ data: r }"><span class="num block">{{ money(r.revenue) }}</span></template>
      </Column>
      <Column field="spent" header="Расходы" sortable style="width: 170px">
        <template #body="{ data: r }"><span class="num block">{{ money(r.spent) }}</span></template>
      </Column>
      <Column field="profit" header="Прибыль" sortable style="width: 170px">
        <template #body="{ data: r }"><span class="num block">{{ money(r.profit) }}</span></template>
      </Column>
      <Column field="debt" header="Долг клиентов" sortable style="width: 170px">
        <template #body="{ data: r }">
          <span class="num block" :style="Number(r.debt) > 0 ? { color: 'var(--color-flag)' } : undefined">
            {{ money(r.debt) }}
          </span>
        </template>
      </Column>
      <Column field="overdue_count" header="Просрочено" sortable style="width: 130px">
        <template #body="{ data: r }">
          <span class="num block" :style="Number(r.overdue_count) > 0 ? { color: 'var(--color-flag)' } : undefined">
            {{ num(r.overdue_count) }}
          </span>
        </template>
      </Column>
      <ColumnGroup type="footer" v-if="data?.rows.length">
        <Row>
          <Column footer="Итого" />
          <Column :footer="num(total.orders)" footer-class="num" />
          <Column :footer="money(total.revenue)" footer-class="num" />
          <Column />
          <Column :footer="money(total.profit)" footer-class="num" />
          <Column :colspan="2" />
        </Row>
      </ColumnGroup>
    </DataTable>
  </div>
</template>
