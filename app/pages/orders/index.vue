<script setup lang="ts">
import type { Order, OrderStatus } from '~~/shared/types'
import { money, date, percent } from '~~/shared/format'

definePageMeta({ title: 'nav.orders' })

const { t } = useI18n()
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
// Отменённые прячутся так же, как выданные с доски: не мешать под ногами,
// но не терять из виду. Актуально только для списка — на доске им не место
// в любом случае, поэтому переключение на доску галку сбрасывает.
const showCancelled = ref(false)

/**
 * Доска — вид по умолчанию: список открывают, чтобы понять, что горит,
 * а это и есть доска. Вид живёт в адресе, а не в хранилище: /orders?view=list
 * можно повесить закладкой и отправить ссылкой.
 */
const board = computed(() => route.query.view !== 'list')
const setView = (v: 'list' | 'board') =>
  navigateTo({ query: { ...route.query, view: v === 'list' ? 'list' : undefined } })

const VIEWS = computed(() => [
  { label: t('orders.board'), value: 'board' },
  { label: t('orders.list'), value: 'list' },
])
const viewModel = computed({
  get: () => (board.value ? 'board' : 'list'),
  set: (v: string) => setView(v === 'list' ? 'list' : 'board'),
})

/** Пустой статус в Select значит «все» — 0 читалось бы как код статуса. */
const statusOptions = computed(() => [
  { code: 0, name: t('orders.allStatuses') },
  ...(statuses.value ?? []),
])

/** Просрочку красим строкой целиком — так же, как раньше делал CSS-класс. */
const rowClass = (o: Order) => (o.overdue ? 'overdue' : '')

// На доске колонки и есть статусы — фильтр по статусу оставил бы её однорукой.
watch(board, on => { if (on) { status.value = 0; showCancelled.value = false } })

const { data: statuses } = useFetch<OrderStatus[]>('/api/statuses')
// Без await: страница рисует свой каркас сразу, а список встаёт на место,
// когда придёт ответ. Скелет держится, пока orders === undefined — то есть
// только на самой первой загрузке; смена фильтра переспрашивает список,
// но старые строки остаются на месте, а не мигают заново скелетом.
const { data: orders, refresh } = useFetch<Order[]>('/api/orders', {
  query: {
    q: search,
    status,
    overdue: computed(() => (overdue.value ? '1' : '')),
    mine: computed(() => (mine.value ? '1' : '')),
    showCancelled: computed(() => (showCancelled.value ? '1' : '')),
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
    <!-- Реструктура: заголовок, переключатель вида и кнопка создания были
         отдельной строкой над строкой поиска и галочек — теперь заголовок
         и поиск делят одну строку, переключатель с кнопкой прижаты справа. -->
    <div class="mb-4 flex flex-wrap items-center gap-4">
      <h1 class="mr-2 text-2xl font-medium">{{ t('nav.orders') }}</h1>
      <IconField class="max-w-80 flex-1">
        <InputIcon>
          <Icon name="ph:magnifying-glass" size="15" />
        </InputIcon>
        <InputText v-model="q" :placeholder="t('orders.searchPlaceholder')" fluid />
      </IconField>
      <SelectButton
        v-model="viewModel" :options="VIEWS" option-label="label" option-value="value"
        :allow-empty="false" class="ml-auto"
      />
      <Button v-if="canEdit" :label="t('orders.create')" as="router-link" to="/orders/new" />
    </div>

    <div class="mb-5 flex flex-wrap items-center gap-x-4 gap-y-3">
      <Select
        v-if="!board" v-model="status" :options="statusOptions"
        option-label="name" option-value="code" class="w-48"
      />
      <div class="flex items-center gap-2">
        <Checkbox v-model="overdue" input-id="only-late" binary />
        <label for="only-late" class="cursor-pointer text-sm">{{ t('orders.onlyOverdue') }}</label>
      </div>
      <div class="flex items-center gap-2">
        <Checkbox v-model="mine" input-id="only-mine" binary />
        <label for="only-mine" class="cursor-pointer text-sm">{{ t('orders.onlyMine') }}</label>
      </div>
      <div v-if="!board" class="flex items-center gap-2">
        <Checkbox v-model="showCancelled" input-id="show-cancelled" binary />
        <label for="show-cancelled" class="cursor-pointer text-sm">{{ t('orders.showCancelled') }}</label>
      </div>
    </div>

    <!-- Скелет только на первой загрузке — данных ещё нет вовсе.
         SPA отдаёт пустой экран, пока не пришёл ответ API; блоки-заглушки
         занимают место будущих колонок и строк, чтобы страница не мигала
         пустотой между переходом и данными. -->
    <div v-if="orders === undefined" class="board-scroll">
      <div class="board" aria-hidden="true">
        <div v-for="col in 3" :key="col" class="board-col p-4">
          <Skeleton width="60%" height="1.1rem" class="mb-4" />
          <Skeleton v-for="card in 2" :key="card" height="5.5rem" class="mb-3" border-radius="12px" />
        </div>
      </div>
    </div>

    <template v-else-if="board">
      <OrderBoard
        :orders="orders ?? []"
        :statuses="statuses ?? []"
        @changed="refresh"
      />
      <p v-if="doneCount" class="mt-4 text-sm text-ink45">
        {{ t('orders.doneOffBoard', { count: doneCount }) }}
        <button type="button" class="underline decoration-rule underline-offset-4 hover:decoration-ink"
                @click="setView('list')">{{ t('orders.openList') }}</button>.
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
            {{ t('orders.emptyFiltered') }}
          </template>
          <template v-else>
            {{ t('orders.emptyNone') }}
          </template>
        </span>
      </template>

      <Column field="number" :header="t('common.number')" sortable style="width: 170px">
        <template #body="{ data }">
          <NuxtLink
            :to="`/orders/${data.id}`"
            class="num !text-left font-medium underline decoration-rule underline-offset-4 hover:decoration-ink"
          >{{ data.number }}</NuxtLink>
          <Tag v-if="data.cancelled_at" :value="t('order.cancelledBadge')" severity="danger" class="ml-2" />
        </template>
      </Column>

      <Column field="client_name" :header="t('common.client')" sortable />

      <Column field="manager_name" :header="t('common.manager')" sortable style="width: 160px">
        <template #body="{ data }">
          <span :class="data.manager_name ? '' : 'text-ink45'">{{ data.manager_name ?? t('common.notSet') }}</span>
        </template>
      </Column>

      <Column field="deadline" :header="t('common.deadline')" sortable style="width: 130px">
        <template #body="{ data }">
          <span class="num !text-left" :style="data.overdue ? { color: 'var(--color-flag)' } : undefined">
            {{ date(data.deadline) }}
          </span>
        </template>
      </Column>

      <Column field="status" :header="t('common.status')" sortable style="width: 210px">
        <template #body="{ data }">
          <OrderStage :milestone="data.milestone" :code="data.status" />
        </template>
      </Column>

      <Column field="discount_percent" :header="t('common.discount')" sortable style="width: 100px">
        <template #body="{ data }"><span class="num block">{{ percent(data.discount_percent) }}</span></template>
      </Column>

      <Column field="total" :header="t('common.contractTotal')" sortable style="width: 180px">
        <template #body="{ data }"><span class="num block">{{ money(data.total) }}</span></template>
      </Column>

      <Column field="due" :header="t('common.due')" sortable style="width: 180px">
        <template #body="{ data }">
          <span class="num block" :style="Number(data.due) > 0 ? { color: 'var(--color-flag)' } : undefined">
            {{ money(data.due) }}
          </span>
        </template>
      </Column>
    </DataTable>
  </div>
</template>
