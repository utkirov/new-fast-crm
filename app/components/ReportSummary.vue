<script setup lang="ts">
import type { SummaryReport } from '~~/shared/types'
import { money, num } from '~~/shared/format'

const { t } = useI18n()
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
  <div v-if="data">
    <!-- Верхняя строка — то, ради чего сводку открывают: выручка, прибыль,
         маржа, долг. Шкалы держат доли от выручки, а не выдуманный ряд. -->
    <div class="tiles mb-6">
      <StatTile
        icon="money" :label="t('summary.contractsTotal')" :value="money(data.revenue)"
        :hint="t('summary.contractsHint')"
      />
      <StatTile
        icon="check" :label="t('summary.profit')" :value="money(data.profit)"
        :hint="t('summary.profitHint')"
        :share="Number(data.revenue) > 0 ? Number(data.profit) / Number(data.revenue) : 0"
        :alarm="Number(data.profit) < 0"
      />
      <StatTile
        icon="box" :label="t('summary.margin')" :value="marginText"
        :hint="t('summary.marginHint')"
        :share="data.margin ?? 0" tone="info"
      />
      <StatTile
        icon="alert" :label="t('clients.statDebt')" :value="money(data.debt)"
        :hint="t('summary.overdueHint', { count: num(data.overdue_count) })"
        tone="flag" :alarm="Number(data.debt) > 0"
      />
    </div>

    <!-- Динамика за период — единственный график в приложении, поэтому
         своя карточка сверху, а не ещё один пункт в списке цифр. -->
    <div class="p-card-plain mb-6 p-6">
      <div class="label mb-4">{{ t('summary.trendTitle') }}</div>
      <RevenueTrendChart :points="data.trend" />
    </div>

    <!-- lg:grid-cols-3, а не голое grid-cols-3: три definition-list на всю
         ширину телефона слиплись бы в нечитаемую колонку — единственное
         место в «Сводке», где не было точки перелома. -->
    <div class="grid grid-cols-1 gap-6 lg:grid-cols-3">
    <div class="p-card-plain p-6">
      <div class="label mb-4">{{ t('summary.periodOrdersTitle') }}</div>
      <p class="mb-4 text-xs text-ink45">{{ t('summary.periodOrdersHint') }}</p>
      <dl class="space-y-3 text-sm">
        <div class="flex justify-between gap-4">
          <dt class="text-ink70">{{ t('clients.ordersCount') }}</dt>
          <dd class="num">{{ num(data.orders_count) }}</dd>
        </div>
        <div class="flex justify-between gap-4">
          <dt class="text-ink70">{{ t('summary.avgOrder') }}</dt>
          <dd class="num">{{ money(data.avg_order) }}</dd>
        </div>
        <div class="flex justify-between gap-4">
          <dt class="text-ink70">{{ t('order.subtotal') }}</dt>
          <dd class="num">{{ money(data.subtotal) }}</dd>
        </div>
        <div class="flex justify-between gap-4 border-t border-ink pt-3">
          <dt class="font-medium">{{ t('summary.contractsTotal') }}</dt>
          <dd class="num font-medium">{{ money(data.revenue) }}</dd>
        </div>
        <div class="flex justify-between gap-4">
          <dt class="text-ink70">{{ t('summary.expensesForOrders') }}</dt>
          <dd class="num">{{ money(data.spent) }}</dd>
        </div>
        <div class="flex justify-between gap-4 border-t border-rule pt-3">
          <dt class="font-medium">{{ t('summary.profit') }}</dt>
          <dd class="num font-medium" :style="Number(data.profit) < 0 ? { color: 'var(--color-flag)' } : undefined">
            {{ money(data.profit) }}
          </dd>
        </div>
        <div class="flex justify-between gap-4">
          <dt class="text-ink70">{{ t('summary.margin') }}</dt>
          <dd class="num">{{ marginText }}</dd>
        </div>
      </dl>
    </div>

    <div class="p-card-plain p-6">
      <div class="label mb-4">{{ t('summary.cashflowTitle') }}</div>
      <p class="mb-4 text-xs text-ink45">
        {{ t('summary.cashflowHint') }}
      </p>
      <dl class="space-y-3 text-sm">
        <div class="flex justify-between gap-4">
          <dt class="text-ink70">{{ t('order.paidIn') }}</dt>
          <dd class="num">{{ money(data.paid_in) }}</dd>
        </div>
        <div class="flex justify-between gap-4">
          <dt class="text-ink70">{{ t('summary.spentOut') }}</dt>
          <dd class="num">{{ money(data.spent_out) }}</dd>
        </div>
      </dl>

      <div v-if="data.expenses_by_category.length" class="mt-6">
        <div class="label mb-3">{{ t('summary.expensesByCategory') }}</div>
        <dl class="space-y-2 text-sm">
          <div v-for="c in data.expenses_by_category" :key="c.code" class="flex justify-between gap-4">
            <dt class="text-ink70">{{ t('expenseCategory.' + c.code) }}</dt>
            <dd class="num">{{ money(c.amount) }}</dd>
          </div>
        </dl>
      </div>
    </div>

    <div class="p-card-plain self-start p-6">
      <div class="label mb-4">{{ t('summary.todayTitle') }}</div>
      <p class="mb-4 text-xs text-ink45">{{ t('summary.todayHint') }}</p>
      <dl class="space-y-3 text-sm">
        <div class="flex justify-between gap-4">
          <dt class="text-ink70">{{ t('clients.statDebt') }}</dt>
          <dd class="num" :style="Number(data.debt) > 0 ? { color: 'var(--color-flag)' } : undefined">
            {{ money(data.debt) }}
          </dd>
        </div>
        <div class="flex justify-between gap-4">
          <dt class="text-ink70">{{ t('summary.overdueOrdersCount') }}</dt>
          <dd class="num" :style="data.overdue_count > 0 ? { color: 'var(--color-flag)' } : undefined">
            {{ num(data.overdue_count) }}
          </dd>
        </div>
      </dl>
      <Button
        class="mt-6" fluid severity="secondary" outlined
        :label="t('summary.showOverdue')" as="router-link" to="/orders?overdue=1"
      />
    </div>
    </div>

    <ReportBreakdowns
      class="mt-6"
      :services="data.top_services" :categories="data.by_category" :statuses="data.by_status"
    />
  </div>
</template>
