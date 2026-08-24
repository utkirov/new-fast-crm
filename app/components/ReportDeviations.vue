<script setup lang="ts">
import type { DeviationRow } from '~~/shared/types'
import { money, num, date } from '~~/shared/format'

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
      Позиции, где менеджер поправил цену под тираж. Отклонение не запрещено —
      отчёт показывает, где и на сколько цена ушла от прайса.
    </p>

    <table class="tbl">
      <thead>
        <tr>
          <th style="width: 140px">Заказ</th>
          <th style="width: 110px">Создан</th>
          <th>Клиент</th>
          <th>Позиция</th>
          <th class="num" style="width: 100px">Кол-во</th>
          <th class="num" style="width: 130px">Прайс</th>
          <th class="num" style="width: 130px">Факт</th>
          <th class="num" style="width: 140px">Отклонение</th>
          <th class="num" style="width: 80px">Доля</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="r in data?.rows" :key="r.id">
          <td>
            <NuxtLink :to="`/orders/${r.order_id}`" class="num !text-left underline decoration-rule underline-offset-4 hover:decoration-ink">
              {{ r.number }}
            </NuxtLink>
          </td>
          <td class="num !text-left">{{ date(r.created_at) }}</td>
          <td>{{ r.client_name }}</td>
          <td>{{ r.name_snapshot }}</td>
          <td class="num">{{ num(r.qty, 3) }} {{ r.unit }}</td>
          <td class="num">{{ money(r.list_price) }}</td>
          <td class="num">{{ money(r.price) }}</td>
          <td class="num" :style="Number(r.diff_total) < 0 ? { color: 'var(--color-flag)' } : undefined">
            {{ Number(r.diff_total) > 0 ? '+' : '' }}{{ money(r.diff_total) }}
          </td>
          <td class="num">{{ share(r.diff_share) }}</td>
        </tr>
        <tr v-if="!data?.rows.length">
          <td colspan="9" class="text-ink70">За этот период цену не правили ни разу.</td>
        </tr>
      </tbody>
      <tfoot v-if="data?.rows.length">
        <tr class="font-medium">
          <td colspan="7">Итого отклонение</td>
          <td class="num" :style="totalDiff < 0 ? { color: 'var(--color-flag)' } : undefined">
            {{ totalDiff > 0 ? '+' : '' }}{{ money(totalDiff) }}
          </td>
          <td />
        </tr>
      </tfoot>
    </table>
  </div>
</template>
