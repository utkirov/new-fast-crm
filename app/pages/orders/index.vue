<script setup lang="ts">
import type { Order, OrderStatus } from '~~/shared/types'
import { money, date, dateInput, percent } from '~~/shared/format'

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

/**
 * Вид живёт в адресе, а не в хранилище: /orders?view=board можно повесить
 * закладкой на мониторе в цехе и отправить ссылкой.
 */
const board = computed(() => route.query.view === 'board')
const setView = (v: 'list' | 'board') =>
  navigateTo({ query: { ...route.query, view: v === 'board' ? 'board' : undefined } })

const VIEWS = [{ label: 'Список', value: 'list' }, { label: 'Доска', value: 'board' }]
const viewModel = computed({
  get: () => (board.value ? 'board' : 'list'),
  set: (v: string) => setView(v === 'board' ? 'board' : 'list'),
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

/**
 * Плитки отвечают на вопрос про сроки, а не про деньги: список заказов
 * открывают, чтобы понять, что горит и что сдавать, — суммы живут в «Сводке».
 * «Сегодня» приходит с сервера (app_today), часы браузера тут не при делах.
 */
const { data: period } = await useFetch<{ from: string, to: string }>('/api/period')
const today = computed(() => period.value?.to ?? '')
const tomorrow = computed(() => {
  if (!today.value) return ''
  const d = new Date(today.value + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
})

const totals = computed(() => (orders.value ?? []).reduce((a, o) => {
  const day = dateInput(o.deadline)
  const open = o.status < 40
  return {
    today: a.today + (open && day === today.value ? 1 : 0),
    tomorrow: a.tomorrow + (open && day === tomorrow.value ? 1 : 0),
    overdue: a.overdue + (o.overdue ? 1 : 0),
    ready: a.ready + (o.status === 30 ? 1 : 0),
  }
}, { today: 0, tomorrow: 0, overdue: 0, ready: 0 }))

const { data: statuses } = await useFetch<OrderStatus[]>('/api/statuses')
const { data: orders, status: loading, refresh } = await useFetch<Order[]>('/api/orders', {
  query: {
    q: search,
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
        <SelectButton
          v-model="viewModel" :options="VIEWS" option-label="label" option-value="value"
          :allow-empty="false"
        />
        <Button v-if="canEdit" label="Создать заказ" as="router-link" to="/orders/new" />
      </div>
    </div>

    <div class="mb-4 flex flex-wrap items-center gap-3">
      <IconField class="max-w-80">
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
    </div>

    <div v-if="orders?.length" class="tiles mb-5">
      <Card class="tile-card">
        <template #content>
          <div class="text-[0.8125rem] text-ink45">Сдаём сегодня</div>
          <div class="num !text-left mt-1 text-[1.3125rem] font-medium">{{ totals.today }}</div>
        </template>
      </Card>
      <Card class="tile-card">
        <template #content>
          <div class="text-[0.8125rem] text-ink45">Сдаём завтра</div>
          <div class="num !text-left mt-1 text-[1.3125rem] font-medium">{{ totals.tomorrow }}</div>
        </template>
      </Card>
      <Card class="tile-card">
        <template #content>
          <div class="text-[0.8125rem] text-ink45">Просрочено</div>
          <div class="num !text-left mt-1 text-[1.3125rem] font-medium" :class="{ flag: totals.overdue >0 }">{{ totals.overdue }}</div>
        </template>
      </Card>
      <Card class="tile-card">
        <template #content>
          <div class="text-[0.8125rem] text-ink45">Ждёт выдачи</div>
          <div class="num !text-left mt-1 text-[1.3125rem] font-medium">{{ totals.ready }}</div>
        </template>
      </Card>
    </div>

    <OrderBoard
      v-if="board"
      :orders="orders ?? []"
      :statuses="statuses ?? []"
      @changed="refresh"
    />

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
