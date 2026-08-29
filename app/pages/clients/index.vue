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
// Без await: список часто открывают со «Сводки» или заказа, и он не должен
// держать переход, пока грузится, — скелет вместо него до первого ответа.
const { data: clients } = useFetch<Client[]>('/api/clients', {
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
          <Icon name="ph:magnifying-glass" size="15" />
        </InputIcon>
        <InputText v-model="q" placeholder="Поиск по названию или телефону" fluid />
      </IconField>
      <div class="flex items-center gap-2">
        <Checkbox v-model="debtors" input-id="only-debtors" binary />
        <label for="only-debtors" class="cursor-pointer text-sm">Только должники</label>
      </div>
    </div>

    <!-- Скелет только до первого ответа — clients === undefined. Пустой список
         по делу («никого не нашли») показывает свой собственный текст ниже,
         это не то же самое, что «ещё не пришли данные». -->
    <div v-if="clients === undefined" aria-hidden="true">
      <div class="tiles mb-5">
        <Skeleton v-for="i in 4" :key="i" height="5.5rem" border-radius="16px" />
      </div>
      <Skeleton v-for="i in 6" :key="i" height="3rem" class="mb-2" />
    </div>

    <template v-else>
    <div v-if="clients?.length" class="tiles mb-5">
      <StatTile icon="users" label="Клиентов" :value="clients.length" hint="в показанном списке" />
      <StatTile
        icon="money" label="Накоплено за всё время" :value="money(totals.accumulated)"
        hint="оплаты плюс оборот до системы"
      />
      <!-- Без шкалы намеренно: доли, которая бы не врала, тут нет.
           Долг легко превышает накопленное — несколько крупных открытых
           заказов, и полоса упирается в край, ничего больше не сообщая.
           Осмысленное отношение несёт соседняя плитка: должников из всех. -->
      <StatTile
        icon="alert" label="Дебиторка" :value="money(totals.debt)"
        hint="ещё не оплачено по всем заказам" :alarm="totals.debt > 0"
      />
      <StatTile
        icon="users" label="Должников" :value="totals.debtors"
        :hint="`из ${clients.length} в списке`"
        :share="totals.debtors / clients.length" tone="flag" :alarm="totals.debtors > 0"
      />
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
    </template>
  </div>
</template>
