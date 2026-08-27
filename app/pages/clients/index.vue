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
      <Button v-if="canEdit" label="Добавить клиента" as="router-link" to="/clients/new" />
    </div>

    <div class="mb-4 flex flex-wrap items-center gap-4">
      <IconField class="max-w-96">
        <InputIcon>
          <svg width="15" height="15" viewBox="0 0 20 20" fill="none">
            <circle cx="9" cy="9" r="6" stroke="currentColor" stroke-width="1.6" />
            <path d="M13.5 13.5 17 17" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
          </svg>
        </InputIcon>
        <InputText v-model="q" placeholder="Поиск по названию или телефону" fluid />
      </IconField>
      <div class="flex items-center gap-2">
        <Checkbox v-model="debtors" input-id="only-debtors" binary />
        <label for="only-debtors" class="cursor-pointer text-sm">Только должники</label>
      </div>
    </div>

    <div v-if="clients?.length" class="tiles mb-5">
      <Card class="tile-card">
        <template #content>
          <div class="text-[0.8125rem] text-ink45">Клиентов</div>
          <div class="num !text-left mt-1 text-[1.3125rem] font-medium">{{ clients.length }}</div>
        </template>
      </Card>
      <Card class="tile-card">
        <template #content>
          <div class="text-[0.8125rem] text-ink45">Накоплено за всё время</div>
          <div class="num !text-left mt-1 text-[1.3125rem] font-medium">{{ money(totals.accumulated) }}</div>
        </template>
      </Card>
      <Card class="tile-card">
        <template #content>
          <div class="text-[0.8125rem] text-ink45">Дебиторка</div>
          <div class="num !text-left mt-1 text-[1.3125rem] font-medium" :class="{ flag: totals.debt >0 }">{{ money(totals.debt) }}</div>
        </template>
      </Card>
      <Card class="tile-card">
        <template #content>
          <div class="text-[0.8125rem] text-ink45">Должников</div>
          <div class="num !text-left mt-1 text-[1.3125rem] font-medium" :class="{ flag: totals.debtors >0 }">{{ totals.debtors }}</div>
        </template>
      </Card>
    </div>

    <DataTable
      :value="clients ?? []" data-key="id" sort-field="name" :sort-order="1" removable-sort
    >
      <template #empty>
        <span class="text-ink70">
          <template v-if="debtors">Должников нет — все заказы оплачены полностью.</template>
          <template v-else-if="q">По запросу «{{ q }}» никого нет. Проверьте написание или очистите поиск.</template>
          <template v-else>Клиентов пока нет. Заведите первого — скидка посчитается сама.</template>
        </span>
      </template>

      <Column field="name" header="Клиент" sortable>
        <template #body="{ data }">
          <NuxtLink :to="`/clients/${data.id}`" class="underline decoration-rule underline-offset-4 hover:decoration-ink">
            {{ data.name }}
          </NuxtLink>
          <Tag v-if="!data.active" value="архив" severity="secondary" class="ml-2" />
        </template>
      </Column>

      <Column field="type" header="Тип" sortable style="width: 130px">
        <template #body="{ data }"><span class="text-ink70">{{ CLIENT_TYPES[(data as Client).type] }}</span></template>
      </Column>

      <Column field="phone" header="Телефон" style="width: 190px">
        <template #body="{ data }"><span class="num !text-left text-ink70">{{ data.phone || '—' }}</span></template>
      </Column>

      <Column field="accumulated" header="Накоплено" sortable style="width: 190px">
        <template #body="{ data }"><span class="num block">{{ money(data.accumulated) }}</span></template>
      </Column>

      <Column field="discount" header="Скидка" sortable style="width: 140px">
        <template #body="{ data }">
          <span class="num block">
            {{ percent(data.discount) }}
            <span v-if="data.manual_discount !== null" class="label ml-1">вручную</span>
          </span>
        </template>
      </Column>

      <Column field="orders_count" header="Заказов" sortable style="width: 110px">
        <template #body="{ data }"><span class="num block">{{ data.orders_count }}</span></template>
      </Column>

      <Column field="debt" header="Долг" sortable style="width: 170px">
        <template #body="{ data }">
          <span class="num block" :style="Number(data.debt) > 0 ? { color: 'var(--color-flag)' } : undefined">
            {{ money(data.debt) }}
          </span>
        </template>
      </Column>
    </DataTable>
  </div>
</template>
