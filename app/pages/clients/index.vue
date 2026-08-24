<script setup lang="ts">
import { type Client, CLIENT_TYPES } from '~~/shared/types'
import { money, percent } from '~~/shared/format'

definePageMeta({ title: 'Клиенты' })

const { user } = useUserSession()
const canEdit = computed(() => user.value?.role === 'director' || user.value?.role === 'manager')

const q = ref('')
const { data: clients, status } = await useFetch<Client[]>('/api/clients', { query: { q } })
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

    <input v-model="q" class="input mb-4 max-w-96" placeholder="Поиск по названию или телефону">

    <table class="tbl">
      <thead>
        <tr>
          <th>Клиент</th>
          <th>Тип</th>
          <th>Телефон</th>
          <th class="num">Накоплено</th>
          <th class="num">Скидка</th>
          <th class="num">Заказов</th>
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
        </tr>
        <tr v-if="status !== 'pending' && !clients?.length">
          <td colspan="6" class="text-ink70">
            <template v-if="q">По запросу «{{ q }}» никого нет. Проверьте написание или очистите поиск.</template>
            <template v-else>Клиентов пока нет. Заведите первого — скидка посчитается сама.</template>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
