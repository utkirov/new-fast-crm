<script setup lang="ts">
import type { Order, OrderStatus } from '~~/shared/types'
import { money, date, percent } from '~~/shared/format'

definePageMeta({ title: 'Заказы' })

const { user } = useUserSession()
const canEdit = computed(() => user.value?.role === 'director' || user.value?.role === 'manager')

// Со «Сводки» приходят по ссылке /orders?overdue=1 — фильтр должен подхватиться.
const route = useRoute()
const q = ref('')
const status = ref(0)
const overdue = ref(route.query.overdue === '1')

/**
 * Вид живёт в адресе, а не в хранилище: /orders?view=board можно повесить
 * закладкой на мониторе в цехе и отправить ссылкой.
 */
const board = computed(() => route.query.view === 'board')
const setView = (v: 'list' | 'board') =>
  navigateTo({ query: { ...route.query, view: v === 'board' ? 'board' : undefined } })

// На доске колонки и есть статусы — фильтр по статусу оставил бы её однорукой.
watch(board, on => { if (on) status.value = 0 })

/** Итоги считаются по тому, что показано: фильтры на них влияют, и это честно. */
const totals = computed(() => (orders.value ?? []).reduce((a, o) => ({
  total: a.total + Number(o.total),
  paid: a.paid + Number(o.paid),
  due: a.due + Number(o.due),
  overdue: a.overdue + (o.overdue ? 1 : 0),
}), { total: 0, paid: 0, due: 0, overdue: 0 }))

const { data: statuses } = await useFetch<OrderStatus[]>('/api/statuses')
const { data: orders, status: loading, refresh } = await useFetch<Order[]>('/api/orders', {
  query: {
    q,
    status,
    overdue: computed(() => (overdue.value ? '1' : '')),
  },
})
</script>

<template>
  <div>
    <div class="mb-6 flex items-end justify-between gap-4">
      <div>
        <div class="label mb-1">Работа</div>
        <h1 class="text-2xl font-medium">Заказы</h1>
      </div>
      <div class="flex items-center gap-3">
        <div class="flex border border-rule">
          <button
            type="button" class="px-4 py-2 text-sm transition-colors"
            :class="board ? 'text-ink45 hover:text-ink' : 'bg-ink text-white'"
            @click="setView('list')"
          >Список</button>
          <button
            type="button" class="px-4 py-2 text-sm transition-colors"
            :class="board ? 'bg-ink text-white' : 'text-ink45 hover:text-ink'"
            @click="setView('board')"
          >Доска</button>
        </div>
        <NuxtLink v-if="canEdit" to="/orders/new" class="btn">Создать заказ</NuxtLink>
      </div>
    </div>

    <div class="mb-4 flex flex-wrap items-center gap-3">
      <input v-model="q" class="input max-w-80" placeholder="Номер заказа или клиент">
      <select v-if="!board" v-model.number="status" class="input" style="width: 190px">
        <option :value="0">Все статусы</option>
        <option v-for="s in statuses" :key="s.code" :value="s.code">{{ s.name }}</option>
      </select>
      <label class="flex items-center gap-2 text-sm">
        <input v-model="overdue" type="checkbox">
        Только просроченные
      </label>
    </div>

    <div v-if="orders?.length" class="tiles mb-5">
      <div class="tile">
        <span>Сумма договоров</span>
        <strong>{{ money(totals.total) }}</strong>
      </div>
      <div class="tile">
        <span>Поступило</span>
        <strong>{{ money(totals.paid) }}</strong>
      </div>
      <div class="tile">
        <span>Остаток к оплате</span>
        <strong :class="{ flag: totals.due > 0 }">{{ money(totals.due) }}</strong>
      </div>
      <div class="tile">
        <span>Просрочено</span>
        <strong :class="{ flag: totals.overdue > 0 }">{{ totals.overdue }}</strong>
      </div>
    </div>

    <OrderBoard
      v-if="board"
      :orders="orders ?? []"
      :statuses="statuses ?? []"
      @changed="refresh"
    />

    <table v-else class="tbl">
      <thead>
        <tr>
          <th style="width: 170px">Номер</th>
          <th>Клиент</th>
          <th style="width: 120px">Срок</th>
          <th style="width: 210px">Статус</th>
          <th class="num" style="width: 90px">Скидка</th>
          <th class="num" style="width: 170px">Сумма договора</th>
          <th class="num" style="width: 170px">Остаток к оплате</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="o in orders" :key="o.id" :class="{ overdue: o.overdue }">
          <td>
            <NuxtLink :to="`/orders/${o.id}`" class="num !text-left underline decoration-rule underline-offset-4 hover:decoration-ink">
              {{ o.number }}
            </NuxtLink>
          </td>
          <td>{{ o.client_name }}</td>
          <td class="num !text-left" :style="o.overdue ? { color: 'var(--color-flag)' } : undefined">
            {{ date(o.deadline) }}
          </td>
          <td>
            <StatusBar :milestone="o.milestone" :name="o.status_name" />
          </td>
          <td class="num">{{ percent(o.discount_percent) }}</td>
          <td class="num">{{ money(o.total) }}</td>
          <td class="num" :style="Number(o.due) > 0 ? { color: 'var(--color-flag)' } : undefined">
            {{ money(o.due) }}
          </td>
        </tr>
        <tr v-if="loading !== 'pending' && !orders?.length">
          <td colspan="7" class="text-ink70">
            <template v-if="q || status || overdue">
              Под фильтры ничего не подошло. Снимите часть условий.
            </template>
            <template v-else>
              Заказов пока нет. Создайте первый — номер и скидка проставятся сами.
            </template>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
