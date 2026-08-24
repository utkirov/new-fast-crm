<script setup lang="ts">
import type { SummaryReport } from '~~/shared/types'
import { money, num } from '~~/shared/format'

const props = defineProps<{ from: string, to: string }>()
const { data } = await useFetch<SummaryReport>('/api/reports/summary', {
  query: { from: computed(() => props.from), to: computed(() => props.to) },
})

const marginText = computed(() =>
  data.value?.margin === null || data.value?.margin === undefined
    ? '—'
    : `${num(data.value.margin * 100, 1)}%`,
)
</script>

<template>
  <div v-if="data" class="grid grid-cols-3 gap-6">
    <div class="sheet border border-rule p-6">
      <div class="label mb-4">Заказы за период</div>
      <p class="mb-4 text-xs text-ink45">Считаются по дате создания заказа.</p>
      <dl class="space-y-3 text-sm">
        <div class="flex justify-between gap-4">
          <dt class="text-ink70">Заказов</dt>
          <dd class="num">{{ num(data.orders_count) }}</dd>
        </div>
        <div class="flex justify-between gap-4">
          <dt class="text-ink70">Сумма позиций</dt>
          <dd class="num">{{ money(data.subtotal) }}</dd>
        </div>
        <div class="flex justify-between gap-4 border-t border-ink pt-3">
          <dt class="font-medium">Сумма договоров</dt>
          <dd class="num font-medium">{{ money(data.revenue) }}</dd>
        </div>
        <div class="flex justify-between gap-4">
          <dt class="text-ink70">Расходы по этим заказам</dt>
          <dd class="num">{{ money(data.spent) }}</dd>
        </div>
        <div class="flex justify-between gap-4 border-t border-rule pt-3">
          <dt class="font-medium">Прибыль</dt>
          <dd class="num font-medium" :style="Number(data.profit) < 0 ? { color: 'var(--color-flag)' } : undefined">
            {{ money(data.profit) }}
          </dd>
        </div>
        <div class="flex justify-between gap-4">
          <dt class="text-ink70">Маржа</dt>
          <dd class="num">{{ marginText }}</dd>
        </div>
      </dl>
    </div>

    <div class="sheet border border-rule p-6">
      <div class="label mb-4">Движение денег за период</div>
      <p class="mb-4 text-xs text-ink45">
        По датам оплат и расходов. С заказами за период не совпадает: заказ мая
        могут оплатить в июле.
      </p>
      <dl class="space-y-3 text-sm">
        <div class="flex justify-between gap-4">
          <dt class="text-ink70">Поступило</dt>
          <dd class="num">{{ money(data.paid_in) }}</dd>
        </div>
        <div class="flex justify-between gap-4">
          <dt class="text-ink70">Потрачено</dt>
          <dd class="num">{{ money(data.spent_out) }}</dd>
        </div>
      </dl>

      <div v-if="data.expenses_by_category.length" class="mt-6">
        <div class="label mb-3">Расходы по категориям</div>
        <dl class="space-y-2 text-sm">
          <div v-for="c in data.expenses_by_category" :key="c.code" class="flex justify-between gap-4">
            <dt class="text-ink70">{{ c.name }}</dt>
            <dd class="num">{{ money(c.amount) }}</dd>
          </div>
        </dl>
      </div>
    </div>

    <div class="sheet self-start border border-rule p-6">
      <div class="label mb-4">На сегодня</div>
      <p class="mb-4 text-xs text-ink45">Состояние дел прямо сейчас, период не влияет.</p>
      <dl class="space-y-3 text-sm">
        <div class="flex justify-between gap-4">
          <dt class="text-ink70">Дебиторка</dt>
          <dd class="num" :style="Number(data.debt) > 0 ? { color: 'var(--color-flag)' } : undefined">
            {{ money(data.debt) }}
          </dd>
        </div>
        <div class="flex justify-between gap-4">
          <dt class="text-ink70">Просроченных заказов</dt>
          <dd class="num" :style="data.overdue_count > 0 ? { color: 'var(--color-flag)' } : undefined">
            {{ num(data.overdue_count) }}
          </dd>
        </div>
      </dl>
      <NuxtLink to="/orders?overdue=1" class="btn-ghost mt-6 block text-center">
        Показать просроченные
      </NuxtLink>
    </div>
  </div>
</template>
