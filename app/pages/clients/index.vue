<script setup lang="ts">
import { type Client, CLIENT_TYPES } from '~~/shared/types'
import { money, percent } from '~~/shared/format'

definePageMeta({ title: 'Клиенты' })

const { user } = useUserSession()
const canEdit = computed(() => user.value?.role === 'director' || user.value?.role === 'manager')

const q = ref('')
// Поиск бил запросом на каждое нажатие клавиши. База локальная и отвечает
// мгновенно, но соединение у PGlite одно — очередь из запросов ей ни к чему.
const search = refDebounced(q, 250)
const debtors = ref(false)
const { data: clients, status } = await useFetch<Client[]>('/api/clients', {
  query: { q: search, debtors: computed(() => (debtors.value ? '1' : '')) },
})

/** Итоги по показанному списку — фильтр «только должники» их сужает. */
const totals = computed(() => (clients.value ?? []).reduce((a, c) => ({
  accumulated: a.accumulated + Number(c.accumulated),
  debt: a.debt + Number(c.debt ?? 0),
  debtors: a.debtors + (Number(c.debt ?? 0) > 0 ? 1 : 0),
}), { accumulated: 0, debt: 0, debtors: 0 }))
</script>

<template>
  <div>
    <div class="mb-6 flex items-end justify-between gap-4">
      <div>
        <div class="label mb-1">Справочник</div>
        <h1 class="text-2xl font-medium">Клиенты</h1>
      </div>
      <NuxtLink v-if="canEdit" to="/clients/new" class="btn">Добавить клиента</NuxtLink>
    </div>

    <div class="mb-4 flex flex-wrap items-center gap-4">
      <input v-model="q" class="input max-w-96" placeholder="Поиск по названию или телефону">
      <label class="flex items-center gap-2 text-sm">
        <input v-model="debtors" type="checkbox">
        Только должники
      </label>
    </div>

    <div v-if="clients?.length" class="tiles mb-5">
      <div class="tile">
        <span>Клиентов</span>
        <strong>{{ clients.length }}</strong>
      </div>
      <div class="tile">
        <span>Накоплено за всё время</span>
        <strong>{{ money(totals.accumulated) }}</strong>
      </div>
      <div class="tile">
        <span>Дебиторка</span>
        <strong :class="{ flag: totals.debt > 0 }">{{ money(totals.debt) }}</strong>
      </div>
      <div class="tile">
        <span>Должников</span>
        <strong :class="{ flag: totals.debtors > 0 }">{{ totals.debtors }}</strong>
      </div>
    </div>

    <table class="tbl">
      <thead>
        <tr>
          <th>Клиент</th>
          <th>Тип</th>
          <th>Телефон</th>
          <th class="num">Накоплено</th>
          <th class="num">Скидка</th>
          <th class="num">Заказов</th>
          <th class="num">Долг</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="c in clients" :key="c.id">
          <td>
            <NuxtLink :to="`/clients/${c.id}`" class="underline decoration-rule underline-offset-4 hover:decoration-ink">
              {{ c.name }}
            </NuxtLink>
            <span v-if="!c.active" class="label ml-2">архив</span>
          </td>
          <td class="text-ink70">{{ CLIENT_TYPES[c.type] }}</td>
          <td class="text-ink70">{{ c.phone || '—' }}</td>
          <td class="num">{{ money(c.accumulated) }}</td>
          <td class="num">
            {{ percent(c.discount) }}
            <span v-if="c.manual_discount !== null" class="label ml-1">вручную</span>
          </td>
          <td class="num">{{ c.orders_count }}</td>
          <td class="num" :style="Number(c.debt) > 0 ? { color: 'var(--color-flag)' } : undefined">
            {{ money(c.debt) }}
          </td>
        </tr>
        <tr v-if="status !== 'pending' && !clients?.length">
          <td colspan="7" class="text-ink70">
            <template v-if="debtors">Должников нет — все заказы оплачены полностью.</template>
            <template v-else-if="q">По запросу «{{ q }}» никого нет. Проверьте написание или очистите поиск.</template>
            <template v-else>Клиентов пока нет. Заведите первого — скидка посчитается сама.</template>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
