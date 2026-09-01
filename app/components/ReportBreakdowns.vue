<script setup lang="ts">
import type { SummaryReport } from '~~/shared/types'
import { money, num } from '~~/shared/format'

const { t } = useI18n()
const props = defineProps<{
  services: SummaryReport['top_services']
  categories: SummaryReport['by_category']
  statuses: SummaryReport['by_status']
}>()

/** Полоска-подложка под именем — доля от самой большой строки списка,
    тот же приём, что бары внутри StatTile: масштаб виден без чисел. */
function scaled<T extends { value: number }>(rows: T[]) {
  const max = Math.max(1, ...rows.map(r => r.value))
  return rows.map(r => ({ ...r, pct: Math.round((r.value / max) * 100) }))
}

const services = computed(() => scaled(props.services.map(s => ({ ...s, value: Number(s.revenue) }))))
const categories = computed(() => scaled(props.categories.map(c => ({ ...c, value: Number(c.revenue) }))))
const statuses = computed(() => scaled(props.statuses.map(s => ({ ...s, value: s.orders_count }))))
</script>

<template>
  <div class="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
    <div class="p-card-plain p-6">
      <div class="label mb-4">{{ t('summary.topServices') }}</div>
      <p v-if="!services.length" class="text-sm text-ink45">{{ t('summary.noPositionsYet') }}</p>
      <ul v-else class="space-y-3">
        <li v-for="s in services" :key="s.name">
          <div class="flex justify-between gap-4 text-sm">
            <span class="min-w-0 truncate text-ink70">{{ s.name }}</span>
            <span class="num shrink-0">{{ money(s.revenue) }}</span>
          </div>
          <div class="mt-1 h-1 rounded-full" style="background: var(--color-rule)">
            <div class="h-1 rounded-full" style="background: var(--color-spot)" :style="{ width: s.pct + '%' }" />
          </div>
        </li>
      </ul>
    </div>

    <div class="p-card-plain p-6">
      <div class="label mb-4">{{ t('summary.revenueByCategory') }}</div>
      <p v-if="!categories.length" class="text-sm text-ink45">{{ t('summary.noPositionsYet') }}</p>
      <ul v-else class="space-y-3">
        <li v-for="c in categories" :key="c.name">
          <div class="flex justify-between gap-4 text-sm">
            <span class="min-w-0 truncate text-ink70">{{ c.name }}</span>
            <span class="num shrink-0">{{ money(c.revenue) }}</span>
          </div>
          <div class="mt-1 h-1 rounded-full" style="background: var(--color-rule)">
            <div class="h-1 rounded-full" style="background: var(--color-info)" :style="{ width: c.pct + '%' }" />
          </div>
        </li>
      </ul>
    </div>

    <div class="p-card-plain p-6">
      <div class="label mb-4">{{ t('summary.ordersByStatus') }}</div>
      <ul class="space-y-3">
        <li v-for="s in statuses" :key="s.code">
          <div class="flex justify-between gap-4 text-sm">
            <span class="text-ink70">{{ t('status.' + s.code) }}</span>
            <span class="num shrink-0">{{ num(s.orders_count) }}</span>
          </div>
          <div class="mt-1 h-1 rounded-full" style="background: var(--color-rule)">
            <div class="h-1 rounded-full" style="background: var(--color-sage)" :style="{ width: s.pct + '%' }" />
          </div>
        </li>
      </ul>
    </div>
  </div>
</template>
