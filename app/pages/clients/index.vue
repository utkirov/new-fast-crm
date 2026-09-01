<script setup lang="ts">
import { type Client, CLIENT_TYPES } from '~~/shared/types'
import { money, percent } from '~~/shared/format'

definePageMeta({ title: 'nav.clients' })

const { t } = useI18n()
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
    <!-- Реструктура: заголовок, поиск и действие раньше стояли двумя
         рядами друг под другом — теперь одной строкой, тиражнее налево. -->
    <div class="mb-5 flex flex-wrap items-center gap-4">
      <div class="mr-2">
        <div class="label mb-1">{{ t('common.reference') }}</div>
        <h1 class="text-2xl font-medium">{{ t('nav.clients') }}</h1>
      </div>

      <IconField class="max-w-80 flex-1">
        <InputIcon>
          <Icon name="ph:magnifying-glass" size="15" />
        </InputIcon>
        <InputText v-model="q" :placeholder="t('clients.searchPlaceholder')" fluid />
      </IconField>

      <div class="flex items-center gap-2">
        <Checkbox v-model="debtors" input-id="only-debtors" binary />
        <label for="only-debtors" class="cursor-pointer text-sm text-ink70">{{ t('clients.onlyDebtors') }}</label>
      </div>

      <Button v-if="canEdit" class="ml-auto" :label="t('clients.add')" as="router-link" to="/clients/new" />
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
      <StatTile icon="users" :label="t('clients.statCount')" :value="clients.length" :hint="t('clients.statCountHint')" />
      <StatTile
        icon="money" :label="t('clients.statAccumulated')" :value="money(totals.accumulated)"
        :hint="t('clients.statAccumulatedHint')"
      />
      <!-- Без шкалы намеренно: доли, которая бы не врала, тут нет.
           Долг легко превышает накопленное — несколько крупных открытых
           заказов, и полоса упирается в край, ничего больше не сообщая.
           Осмысленное отношение несёт соседняя плитка: должников из всех. -->
      <StatTile
        icon="alert" :label="t('clients.statDebt')" :value="money(totals.debt)"
        :hint="t('clients.statDebtHint')" :alarm="totals.debt > 0"
      />
      <StatTile
        icon="users" :label="t('clients.statDebtors')" :value="totals.debtors"
        :hint="t('clients.statDebtorsHint', { count: clients.length })"
        :share="totals.debtors / clients.length" tone="flag" :alarm="totals.debtors > 0"
      />
    </div>

    <DataTable
      :value="clients ?? []" data-key="id" sort-field="name" :sort-order="1" removable-sort
    >
      <template #empty>
        <span class="text-ink70">
          <template v-if="debtors">{{ t('clients.emptyDebtors') }}</template>
          <template v-else-if="q">{{ t('clients.emptyQuery', { q }) }}</template>
          <template v-else>{{ t('clients.emptyNone') }}</template>
        </span>
      </template>

      <Column field="name" :header="t('common.client')" sortable>
        <template #body="{ data }">
          <NuxtLink :to="`/clients/${data.id}`" class="underline decoration-rule underline-offset-4 hover:decoration-ink">
            {{ data.name }}
          </NuxtLink>
          <Tag v-if="!data.active" :value="t('common.archived')" severity="secondary" class="ml-2" />
        </template>
      </Column>

      <Column field="type" :header="t('common.type')" sortable style="width: 130px">
        <template #body="{ data }"><span class="text-ink70">{{ t('clientType.' + (data as Client).type) }}</span></template>
      </Column>

      <Column field="phone" :header="t('common.phone')" style="width: 190px">
        <template #body="{ data }"><span class="num !text-left text-ink70">{{ data.phone || t('common.notSet') }}</span></template>
      </Column>

      <Column field="accumulated" :header="t('clients.accumulated')" sortable style="width: 190px">
        <template #body="{ data }"><span class="num block">{{ money(data.accumulated) }}</span></template>
      </Column>

      <Column field="discount" :header="t('common.discount')" sortable style="width: 140px">
        <template #body="{ data }">
          <span class="num block">
            {{ percent(data.discount) }}
            <span v-if="data.manual_discount !== null" class="label ml-1">{{ t('clients.manualTag') }}</span>
          </span>
        </template>
      </Column>

      <Column field="orders_count" :header="t('clients.ordersCount')" sortable style="width: 110px">
        <template #body="{ data }"><span class="num block">{{ data.orders_count }}</span></template>
      </Column>

      <Column field="debt" :header="t('clients.debt')" sortable style="width: 170px">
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
