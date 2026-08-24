<script setup lang="ts">
import type { AuditEntry } from '~~/shared/types'

const { data: entries } = await useFetch<AuditEntry[]>('/api/audit')

const ACTIONS: Record<AuditEntry['action'], string> = {
  create: 'создано',
  update: 'изменено',
  delete: 'удалено',
}

const ENTITIES: Record<string, string> = {
  order: 'Заказ',
  client: 'Клиент',
  price_item: 'Прайс',
  payment: 'Оплата',
  expense: 'Расход',
  user: 'Пользователь',
  discount_tier: 'Уровень скидки',
}

/** Время в журнале ташкентское и с минутами: дата без часа тут бесполезна. */
const stamp = new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'Asia/Tashkent',
  day: '2-digit', month: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit',
})
</script>

<template>
  <div class="max-w-5xl">
    <p class="mb-6 max-w-prose text-sm text-ink70">
      Кто и что менял. Записи не правятся и не удаляются — показаны последние 200.
    </p>

    <table class="tbl">
      <thead>
        <tr>
          <th style="width: 160px">Когда</th>
          <th style="width: 180px">Кто</th>
          <th style="width: 160px">Что</th>
          <th>Действие</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="e in entries" :key="e.id">
          <td class="num !text-left">{{ stamp.format(new Date(e.at)) }}</td>
          <td>{{ e.user_name }}</td>
          <td class="text-ink70">
            {{ ENTITIES[e.entity] ?? e.entity }}
            <span class="label ml-1">{{ ACTIONS[e.action] }}</span>
          </td>
          <td>{{ e.summary }}</td>
        </tr>
        <tr v-if="!entries?.length">
          <td colspan="4" class="text-ink70">Журнал пуст — записи появятся после первых изменений.</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
