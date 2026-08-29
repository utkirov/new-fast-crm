<script setup lang="ts">
import type { AuditEntry } from '~~/shared/types'
import { dateTime } from '~~/shared/format'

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
  price_group: 'Группа прайса',
  price_category: 'Категория прайса',
  payment: 'Оплата',
  expense: 'Расход',
  user: 'Пользователь',
  discount_tier: 'Уровень скидки',
}
</script>

<template>
  <div class="max-w-5xl">
    <p class="mb-6 max-w-prose text-sm text-ink70">
      Кто и что менял. Записи не правятся и не удаляются — показаны последние 200.
    </p>

    <DataTable :value="entries ?? []" data-key="id" sort-field="at" :sort-order="-1" removable-sort>
      <template #empty>
        <span class="text-ink70">Журнал пуст — записи появятся после первых изменений.</span>
      </template>
      <Column field="at" header="Когда" sortable style="width: 180px">
        <template #body="{ data }">
          <span class="num !text-left">{{ dateTime(data.at) }}</span>
        </template>
      </Column>
      <Column field="user_name" header="Кто" sortable style="width: 200px" />
      <Column field="entity" header="Что" sortable style="width: 190px">
        <template #body="{ data }">
          <span class="text-ink70">{{ ENTITIES[data.entity] ?? data.entity }}</span>
          <Tag :value="ACTIONS[(data as AuditEntry).action]" severity="secondary" class="ml-2" />
        </template>
      </Column>
      <Column field="summary" header="Действие" />
    </DataTable>
  </div>
</template>
