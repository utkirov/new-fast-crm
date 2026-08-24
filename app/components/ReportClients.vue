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

    <table class="tbl">
      <thead>
        <tr>
          <th>Клиент</th>
          <th class="num" style="width: 90px">Заказов</th>
          <th class="num" style="width: 170px">Сумма договоров</th>
          <th class="num" style="width: 150px">Оплачено</th>
          <th class="num" style="width: 150px">Долг</th>
          <th class="num" style="width: 170px">Накоплено</th>
          <th class="num" style="width: 90px">Скидка</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="r in data?.rows" :key="r.id">
          <td>
            <NuxtLink :to="`/clients/${r.id}`" class="underline decoration-rule underline-offset-4 hover:decoration-ink">
              {{ r.name }}
            </NuxtLink>
          </td>
          <td class="num">{{ num(r.orders_count) }}</td>
          <td class="num">{{ money(r.revenue) }}</td>
          <td class="num">{{ money(r.paid) }}</td>
          <td class="num" :style="Number(r.debt) > 0 ? { color: 'var(--color-flag)' } : undefined">
            {{ money(r.debt) }}
          </td>
          <td class="num">{{ money(r.accumulated) }}</td>
          <td class="num">{{ percent(r.discount) }}</td>
        </tr>
        <tr v-if="!data?.rows.length">
          <td colspan="7" class="text-ink70">За этот период заказов не было и долгов нет.</td>
        </tr>
      </tbody>
      <tfoot v-if="data?.rows.length">
        <tr class="font-medium">
          <td>Итого</td>
          <td />
          <td class="num">{{ money(total.revenue) }}</td>
          <td class="num">{{ money(total.paid) }}</td>
          <td class="num">{{ money(total.debt) }}</td>
          <td />
          <td />
        </tr>
      </tfoot>
    </table>
  </div>
</template>
