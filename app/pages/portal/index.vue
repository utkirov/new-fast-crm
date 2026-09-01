<script setup lang="ts">
import { money, date, percent } from '~~/shared/format'

definePageMeta({ layout: 'portal', title: 'portal.myOrders' })

const { t } = useI18n()

interface Me {
  id: number
  name: string
  type: 'legal' | 'person'
  phone: string | null
  accumulated: string
  discount: number
  bonus_balance: string
  due: string
  orders_total: number
  orders_open: number
}

interface PortalOrder {
  id: number
  number: string
  created_at: string
  deadline: string
  status: number
  status_name: string
  milestone: number
  is_final: boolean
  cancelled_at: string | null
  overdue: boolean
  total: string
  paid: string
  due: string
  items_total: number
  items_done: number
  progress: string | null
}

const { data: me } = await useFetch<Me>('/api/portal/me')
const { data: orders } = await useFetch<PortalOrder[]>('/api/portal/orders')

/** Открытые заказы сверху: закрытые интересны реже, чем то, что в работе. */
const open = computed(() => (orders.value ?? []).filter(o => !o.is_final))
const closed = computed(() => (orders.value ?? []).filter(o => o.is_final))
</script>

<template>
  <div v-if="me">
    <h1 class="text-2xl font-medium">{{ me.name }}</h1>
    <p class="mt-2 text-sm text-ink70">
      {{ t('portal.intro') }}
    </p>

    <div class="mt-6 grid gap-4 sm:grid-cols-3">
      <Card class="p-card-plain">
        <template #content>
          <div class="label">{{ t('clients.statAccumulated') }}</div>
          <div class="num !text-left mt-1.5 text-xl font-medium">{{ money(me.accumulated) }}</div>
          <p class="mt-1 text-xs text-ink45">{{ t('portal.accumulatedHint') }}</p>
        </template>
      </Card>
      <Card class="p-card-plain">
        <template #content>
          <div class="label">{{ t('client.bonusBalance') }}</div>
          <div class="num !text-left mt-1.5 text-xl font-medium" style="color: var(--color-spot)">
            {{ money(me.bonus_balance) }}
          </div>
          <p class="mt-1 text-xs text-ink45">
            {{ t('portal.bonusHintBase') }}<template v-if="me.discount">{{ t('portal.bonusHintDiscountSuffix', { percent: percent(me.discount) }) }}</template>
          </p>
        </template>
      </Card>
      <Card class="p-card-plain">
        <template #content>
          <div class="label">{{ t('common.due') }}</div>
          <div
            class="num !text-left mt-1.5 text-xl font-medium"
            :style="Number(me.due) > 0 ? { color: 'var(--color-flag)' } : undefined"
          >{{ money(me.due) }}</div>
          <p class="mt-1 text-xs text-ink45">{{ t('portal.dueHint') }}</p>
        </template>
      </Card>
    </div>

    <h2 class="mb-3 mt-9 text-lg font-medium">{{ t('portal.inProgressTitle') }}</h2>
    <div v-if="open.length" class="flex flex-col gap-3">
      <NuxtLink
        v-for="o in open" :key="o.id" :to="`/portal/orders/${o.id}`"
        class="p-card-plain block px-5 py-4 transition-colors hover:border-ink45"
      >
        <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span class="num font-medium">{{ o.number }}</span>
          <Tag :value="t('status.' + o.status)" severity="secondary" />
          <Tag v-if="o.cancelled_at" :value="t('order.cancelledBadge')" severity="danger" />
          <span
            class="num ml-auto text-sm"
            :style="o.overdue ? { color: 'var(--color-flag)' } : undefined"
          >{{ t('portal.readyBy', { date: date(o.deadline) }) }}</span>
        </div>

        <div v-if="o.items_total" class="mt-3">
          <div class="flex items-baseline justify-between text-xs text-ink45">
            <span>{{ t('portal.doneItemsLabel') }}</span>
            <span class="num">{{ t('order.doneOfTotal', { done: o.items_done, total: o.items_total }) }}</span>
          </div>
          <ProgressBar
            :value="Math.round(Number(o.progress ?? 0) * 100)"
            :show-value="false" class="mt-1" style="height: 5px"
          />
        </div>

        <div class="mt-3 flex flex-wrap items-baseline gap-x-6 gap-y-1 text-sm">
          <span class="text-ink45">{{ t('finance.amount') }} <span class="num text-ink">{{ money(o.total) }}</span></span>
          <span class="text-ink45">{{ t('summary.paid') }} <span class="num text-ink">{{ money(o.paid) }}</span></span>
          <span
            class="num ml-auto font-medium"
            :style="Number(o.due) > 0 ? { color: 'var(--color-flag)' } : { color: 'var(--color-spot)' }"
          >{{ Number(o.due) > 0 ? t('order.boardDue', { amount: money(o.due) }) : t('order.boardPaid') }}</span>
        </div>
      </NuxtLink>
    </div>
    <Card v-else class="p-card-plain">
      <template #content>
        <p class="py-6 text-center text-sm text-ink70">
          {{ t('portal.emptyOpen') }}
        </p>
      </template>
    </Card>

    <template v-if="closed.length">
      <h2 class="mb-3 mt-9 text-lg font-medium">{{ t('portal.closedTitle') }}</h2>
      <div class="flex flex-col gap-2">
        <NuxtLink
          v-for="o in closed" :key="o.id" :to="`/portal/orders/${o.id}`"
          class="p-card-plain flex flex-wrap items-baseline gap-x-4 gap-y-1 px-5 py-3 text-sm transition-colors hover:border-ink45"
        >
          <span class="num font-medium">{{ o.number }}</span>
          <span class="num text-ink45">{{ date(o.created_at) }}</span>
          <span class="num ml-auto">{{ money(o.total) }}</span>
          <span
            v-if="Number(o.due) > 0" class="num"
            style="color: var(--color-flag)"
          >{{ t('order.boardDue', { amount: money(o.due) }) }}</span>
        </NuxtLink>
      </div>
    </template>
  </div>
</template>
