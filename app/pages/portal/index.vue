<script setup lang="ts">
import { money, date, percent } from '~~/shared/format'

definePageMeta({ layout: 'portal', title: 'Мои заказы' })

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
      Здесь ваши заказы: что в работе, когда готово и сколько осталось заплатить.
    </p>

    <div class="mt-6 grid gap-4 sm:grid-cols-3">
      <Card class="p-card-plain">
        <template #content>
          <div class="label">Накоплено за всё время</div>
          <div class="num !text-left mt-1.5 text-xl font-medium">{{ money(me.accumulated) }}</div>
          <p class="mt-1 text-xs text-ink45">Сумма всех ваших оплат</p>
        </template>
      </Card>
      <Card class="p-card-plain">
        <template #content>
          <div class="label">Бонус к списанию</div>
          <div class="num !text-left mt-1.5 text-xl font-medium" style="color: var(--color-spot)">
            {{ money(me.bonus_balance) }}
          </div>
          <p class="mt-1 text-xs text-ink45">
            1% с каждой оплаты — спишите его на любом заказе<template v-if="me.discount">, скидка ещё {{ percent(me.discount) }}</template>
          </p>
        </template>
      </Card>
      <Card class="p-card-plain">
        <template #content>
          <div class="label">Остаток к оплате</div>
          <div
            class="num !text-left mt-1.5 text-xl font-medium"
            :style="Number(me.due) > 0 ? { color: 'var(--color-flag)' } : undefined"
          >{{ money(me.due) }}</div>
          <p class="mt-1 text-xs text-ink45">По всем заказам</p>
        </template>
      </Card>
    </div>

    <h2 class="mb-3 mt-9 text-lg font-medium">В работе</h2>
    <div v-if="open.length" class="flex flex-col gap-3">
      <NuxtLink
        v-for="o in open" :key="o.id" :to="`/portal/orders/${o.id}`"
        class="p-card-plain block px-5 py-4 transition-colors hover:border-ink45"
      >
        <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span class="num font-medium">{{ o.number }}</span>
          <Tag :value="o.status_name" severity="secondary" />
          <span
            class="num ml-auto text-sm"
            :style="o.overdue ? { color: 'var(--color-flag)' } : undefined"
          >к {{ date(o.deadline) }}</span>
        </div>

        <div v-if="o.items_total" class="mt-3">
          <div class="flex items-baseline justify-between text-xs text-ink45">
            <span>Готово позиций</span>
            <span class="num">{{ o.items_done }} из {{ o.items_total }}</span>
          </div>
          <ProgressBar
            :value="Math.round(Number(o.progress ?? 0) * 100)"
            :show-value="false" class="mt-1" style="height: 5px"
          />
        </div>

        <div class="mt-3 flex flex-wrap items-baseline gap-x-6 gap-y-1 text-sm">
          <span class="text-ink45">Сумма <span class="num text-ink">{{ money(o.total) }}</span></span>
          <span class="text-ink45">Оплачено <span class="num text-ink">{{ money(o.paid) }}</span></span>
          <span
            class="num ml-auto font-medium"
            :style="Number(o.due) > 0 ? { color: 'var(--color-flag)' } : { color: 'var(--color-spot)' }"
          >{{ Number(o.due) > 0 ? `остаток ${money(o.due)}` : 'оплачен' }}</span>
        </div>
      </NuxtLink>
    </div>
    <Card v-else class="p-card-plain">
      <template #content>
        <p class="py-6 text-center text-sm text-ink70">
          Сейчас в работе ничего нет. Новый заказ оформит менеджер — он появится здесь сам.
        </p>
      </template>
    </Card>

    <template v-if="closed.length">
      <h2 class="mb-3 mt-9 text-lg font-medium">Выданные</h2>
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
          >остаток {{ money(o.due) }}</span>
        </NuxtLink>
      </div>
    </template>
  </div>
</template>
