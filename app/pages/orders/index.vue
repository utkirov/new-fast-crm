<script setup lang="ts">
import type { Order, OrderStatus } from '~~/shared/types'
import { money, date, percent } from '~~/shared/format'

definePageMeta({ title: 'Заказы' })

const { user } = useUserSession()
const canEdit = computed(() => user.value?.role === 'director' || user.value?.role === 'manager')

// Со «Сводки» приходят по ссылке /orders?overdue=1 — фильтр должен подхватиться.
const route = useRoute()
const q = ref('')
// Поиск бил запросом на каждое нажатие клавиши. База локальная и отвечает
// мгновенно, но соединение у PGlite одно — очередь из запросов ей ни к чему.
const search = refDebounced(q, 250)
const status = ref(0)
const overdue = ref(route.query.overdue === '1')
// «Мои» решает сервер по сессии: интерфейсу не нужно знать свой id.
const mine = ref(false)

/**
 * Доска — вид по умолчанию: список открывают, чтобы понять, что горит,
 * а это и есть доска. Вид живёт в адресе, а не в хранилище: /orders?view=list
 * можно повесить закладкой и отправить ссылкой.
 */
const board = computed(() => route.query.view !== 'list')
const setView = (v: 'list' | 'board') =>
  navigateTo({ query: { ...route.query, view: v === 'list' ? 'list' : undefined } })

const VIEWS = [{ label: 'Доска', value: 'board' }, { label: 'Список', value: 'list' }]
const viewModel = computed({
  get: () => (board.value ? 'board' : 'list'),
  set: (v: string) => setView(v === 'list' ? 'list' : 'board'),
})

/** Пустой статус в Select значит «все» — 0 читалось бы как код статуса. */
const statusOptions = computed(() => [
  { code: 0, name: 'Все статусы' },
  ...(statuses.value ?? []),
])

/** Просрочку красим строкой целиком — так же, как раньше делал CSS-класс. */
const rowClass = (o: Order) => (o.overdue ? 'overdue' : '')

// На доске колонки и есть статусы — фильтр по статусу оставил бы её однорукой.
watch(board, on => { if (on) status.value = 0 })

const { data: statuses } = await useFetch<OrderStatus[]>('/api/statuses')
const { data: orders, refresh } = await useFetch<Order[]>('/api/orders', {
  query: {
    q: search,
    status,
    overdue: computed(() => (overdue.value ? '1' : '')),
    mine: computed(() => (mine.value ? '1' : '')),
  },
})

/**
 * Выданный заказ с доски уходит. Доска — это то, что в работе; законченное
 * копится месяцами и оттеснило бы живое за край экрана. Найти его можно
 * списком и поиском, там оно никуда не делось.
 */
const doneCount = computed(() =>
  (orders.value ?? []).filter(o => (statuses.value ?? []).some(s => s.is_final && s.code === o.status)).length)
</script>

<template>
  <div>
    <div class="mb-6 flex flex-wrap items-end justify-between gap-4">
      <h1 class="text-2xl font-medium">Заказы</h1>
      <div class="flex flex-wrap items-center gap-3">
        <SelectButton
          v-model="viewModel" :options="VIEWS" option-label="label" option-value="value"
          :allow-empty="false"
        />
        <Button v-if="canEdit" label="Создать заказ" as="router-link" to="/orders/new" />
      </div>
    </div>

    <div class="mb-5 flex flex-wrap items-center gap-x-4 gap-y-3">
      <IconField class="w-full sm:max-w-80">
        <InputIcon>
          <svg width="15" height="15" viewBox="0 0 20 20" fill="none">
            <circle cx="9" cy="9" r="6" stroke="currentColor" stroke-width="1.6" />
            <path d="M13.5 13.5 17 17" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
          </svg>
        </InputIcon>
        <InputText v-model="q" placeholder="Номер заказа или клиент" fluid />
      </IconField>
      <Select
        v-if="!board" v-model="status" :options="statusOptions"
        option-label="name" option-value="code" class="w-48"
      />
      <div class="flex items-center gap-2">
        <Checkbox v-model="overdue" input-id="only-late" binary />
        <label for="only-late" class="cursor-pointer text-sm">Только просроченные</label>
      </div>
      <div class="flex items-center gap-2">
        <Checkbox v-model="mine" input-id="only-mine" binary />
        <label for="only-mine" class="cursor-pointer text-sm">Только мои</label>
      </div>
    </div>

    <template v-if="board">
      <OrderBoard
        :orders="orders ?? []"
        :statuses="statuses ?? []"
        @changed="refresh"
      />
      <p v-if="doneCount" class="mt-4 text-sm text-ink45">
        Выданных заказов: {{ doneCount }}. Их на доске нет —
        <button type="button" class="underline decoration-rule underline-offset-4 hover:decoration-ink"
                @click="setView('list')">откройте список</button>.
      </p>
    </template>

    <DataTable
      v-else
      :value="orders ?? []"
      :row-class="rowClass"
      data-key="id"
      sort-field="deadline"
      :sort-order="1"
      removable-sort
      scrollable
      scroll-height="flex"
    >
      <template #empty>
        <span class="text-ink70">
          <template v-if="q || status || overdue">
            Под фильтры ничего не подошло. Снимите часть условий.
          </template>
          <template v-else>
            Заказов пока нет. Создайте первый — номер и скидка проставятся сами.
          </template>
        </span>
      </template>

      <Column field="number" header="Номер" sortable style="width: 170px">
        <template #body="{ data }">
          <NuxtLink
            :to="`/orders/${data.id}`"
            class="num !text-left font-medium underline decoration-rule underline-offset-4 hover:decoration-ink"
          >{{ data.number }}</NuxtLink>
        </template>
      </Column>

      <Column field="client_name" header="Клиент" sortable />

      <Column field="manager_name" header="Менеджер" sortable style="width: 160px">
        <template #body="{ data }">
          <span :class="data.manager_name ? '' : 'text-ink45'">{{ data.manager_name ?? '—' }}</span>
        </template>
      </Column>

      <Column field="deadline" header="Срок" sortable style="width: 130px">
        <template #body="{ data }">
          <span class="num !text-left" :style="data.overdue ? { color: 'var(--color-flag)' } : undefined">
            {{ date(data.deadline) }}
          </span>
        </template>
      </Column>

      <Column field="status" header="Статус" sortable style="width: 210px">
        <template #body="{ data }">
          <OrderStage :milestone="data.milestone" :name="data.status_name" />
        </template>
      </Column>

      <Column field="discount_percent" header="Скидка" sortable style="width: 100px">
        <template #body="{ data }"><span class="num block">{{ percent(data.discount_percent) }}</span></template>
      </Column>

      <Column field="total" header="Сумма договора" sortable style="width: 180px">
        <template #body="{ data }"><span class="num block">{{ money(data.total) }}</span></template>
      </Column>

      <Column field="due" header="Остаток к оплате" sortable style="width: 180px">
        <template #body="{ data }">
          <span class="num block" :style="Number(data.due) > 0 ? { color: 'var(--color-flag)' } : undefined">
            {{ money(data.due) }}
          </span>
        </template>
      </Column>
    </DataTable>
  </div>
</template>
