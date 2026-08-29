<script setup lang="ts">
import {
  type OrderFinance, type ExpenseCategory, type Money,
  type PaymentKind, type PaymentMethod,
  PAYMENT_KINDS, PAYMENT_METHODS,
} from '~~/shared/types'
import { money, date, num, toIsoDate } from '~~/shared/format'

const props = defineProps<{ orderId: number }>()
const emit = defineEmits<{ changed: [] }>()

const { data: fin, refresh } = await useFetch<OrderFinance>(`/api/orders/${props.orderId}/finance`)
const { data: categories } = await useFetch<ExpenseCategory[]>('/api/expense-categories')

const payment = reactive({ date: null as Date | null, amount: '', method: 'transfer', note: '' })
const expense = reactive({ date: null as Date | null, amount: '', category: 'paper', note: '' })

// Select ждёт массив, а не словарь.
const methodOptions = Object.entries(PAYMENT_METHODS).map(([value, label]) => ({ value, label }))

/**
 * Тип оплаты не выбирают: первая по заказу — аванс, дальше просто оплата.
 * Ставит его сервер; здесь только подсказываем, что получится, чтобы
 * подпись в таблице не выглядела сюрпризом.
 */
const nextKind = computed(() => (fin.value?.payments?.length ? 'оплату' : 'аванс'))

const error = ref('')
const busy = ref(false)

async function act(fn: () => Promise<unknown>) {
  error.value = ''
  busy.value = true
  try {
    await fn()
    await refresh()
    // Карточка сверху показывает «поступило» и «остаток» — их тоже надо обновить.
    emit('changed')
  } catch (e) {
    error.value = apiError(e)
  } finally {
    busy.value = false
  }
}

const addPayment = () => act(async () => {
  await $fetch<{ id: number }>(`/api/orders/${props.orderId}/payments`, {
    method: 'POST', body: { ...payment, date: toIsoDate(payment.date) },
  })
  Object.assign(payment, { date: null, amount: '', method: 'transfer', note: '' })
})

/**
 * Ошибочную запись надо чем-то убирать: неверная сумма оплаты живёт
 * в накоплении клиента и тянет уровень скидки будущих заказов.
 *
 * Правки на месте нет намеренно — удалить и внести заново дешевле, чем
 * восемь полей ввода в двух таблицах, а в журнале остаются оба события.
 */
const removePayment = (id: number, amount: Money) => {
  if (!confirm(`Удалить оплату ${money(amount)}? Остаток к оплате пересчитается.`)) return
  return act(() => $fetch(`/api/payments/${id}`, { method: 'DELETE' }))
}

const removeExpense = (id: number, amount: Money) => {
  if (!confirm(`Удалить расход ${money(amount)}? Прибыль по заказу пересчитается.`)) return
  return act(() => $fetch(`/api/expenses/${id}`, { method: 'DELETE' }))
}

/**
 * Расход по аутсорсу считается из состава: у позиций подрядчика есть
 * закупочная цена, и складывать её вручную по семи строкам никто не станет.
 * Запись одна и перезаписывается — состав правят, и кнопка должна давать
 * пересчёт, а не второй расход рядом с первым.
 */
const fromItems = () => {
  if (!confirm('Посчитать расход по аутсорсу из состава заказа? Прежний такой расход будет заменён.')) return
  return act(() => $fetch<{ amount: number, lines: number }>(
    `/api/orders/${props.orderId}/outsource`, { method: 'POST' },
  ))
}

const addExpense = () => act(async () => {
  await $fetch<{ id: number }>(`/api/orders/${props.orderId}/expenses`, {
    method: 'POST', body: { ...expense, date: toIsoDate(expense.date) },
  })
  Object.assign(expense, { date: null, amount: '', category: 'paper', note: '' })
})

/** margin приходит долей (0.4213) — показываем процентом. */
const marginText = computed(() =>
  fin.value?.margin === null || fin.value?.margin === undefined
    ? '—'
    : `${num(Number(fin.value.margin) * 100, 1)}%`,
)
</script>

<template>
  <div v-if="fin">
    <div class="mb-8 flex flex-wrap gap-x-10 gap-y-5">
      <div>
        <div class="label">Расходы по заказу</div>
        <div class="num mt-1 text-lg">{{ money(fin.spent) }}</div>
      </div>
      <div>
        <div class="label">Прибыль</div>
        <div class="num mt-1 text-lg" :style="Number(fin.profit) < 0 ? { color: 'var(--color-flag)' } : undefined">
          {{ money(fin.profit) }}
        </div>
      </div>
      <div>
        <div class="label">Маржа</div>
        <div class="num mt-1 text-lg">{{ marginText }}</div>
      </div>
      <div>
        <div class="label">Остаток к оплате</div>
        <div class="num mt-1 text-lg" :style="Number(fin.due) > 0 ? { color: 'var(--color-flag)' } : undefined">
          {{ money(fin.due) }}
        </div>
      </div>
    </div>

    <div class="label mb-3">Оплаты</div>
    <DataTable :value="fin.payments" data-key="id">
      <template #empty>
        <span class="text-ink70">Оплат ещё не было. Внесите первую — остаток пересчитается сам.</span>
      </template>
      <Column header="Дата" style="width: 140px">
        <template #body="{ data: p }"><span class="num !text-left">{{ date(p.date) }}</span></template>
      </Column>
      <Column header="Тип" style="width: 160px">
        <template #body="{ data: p }">{{ PAYMENT_KINDS[p.kind as PaymentKind] }}</template>
      </Column>
      <Column header="Способ" style="width: 150px">
        <template #body="{ data: p }">
          <span class="text-ink70">{{ PAYMENT_METHODS[p.method as PaymentMethod] }}</span>
        </template>
      </Column>
      <Column header="Комментарий">
        <template #body="{ data: p }">
          <span class="text-ink70">{{ p.note || '—' }}</span>
        </template>
      </Column>
      <Column header="Сумма" style="width: 190px">
        <template #body="{ data: p }"><span class="num block">{{ money(p.amount) }}</span></template>
      </Column>
      <Column style="width: 56px">
        <template #body="{ data: p }">
          <Button
            label="✕" text rounded severity="danger" size="small" :disabled="busy"
            v-tooltip.top="'Удалить оплату'" @click="removePayment(p.id, p.amount)"
          />
        </template>
      </Column>
    </DataTable>

    <form class="mt-3 flex flex-wrap items-end gap-3" @submit.prevent="addPayment">
      <label style="width: 150px">
        <span class="label">Дата</span>
        <DatePicker v-model="payment.date" date-format="dd.mm.yy" show-icon fluid class="mt-1" />
      </label>
      <label style="width: 160px">
        <span class="label">Способ</span>
        <Select v-model="payment.method" :options="methodOptions" option-label="label" option-value="value" fluid class="mt-1" />
      </label>
      <label style="width: 170px">
        <span class="label">Сумма</span>
        <InputText
          class="num mt-1" inputmode="numeric" required fluid
          :model-value="payment.amount" @update:model-value="payment.amount = maskMoney(String($event ?? ''))"
        />
      </label>
      <label class="min-w-48 flex-1">
        <span class="label">Комментарий</span>
        <InputText v-model="payment.note" placeholder="Необязательно" fluid class="mt-1" />
      </label>
      <Button type="submit" :label="`Внести ${nextKind}`" :loading="busy" />
    </form>

    <div class="label mb-3 mt-10">Расходы</div>
    <DataTable :value="fin.expenses" data-key="id">
      <template #empty>
        <span class="text-ink70">
          Расходов по заказу нет. Добавьте бумагу, краску или аутсорс — прибыль пересчитается.
        </span>
      </template>
      <Column header="Дата" style="width: 140px">
        <template #body="{ data: e }"><span class="num !text-left">{{ date(e.date) }}</span></template>
      </Column>
      <Column header="Категория" style="width: 200px">
        <template #body="{ data: e }">{{ e.category_name }}</template>
      </Column>
      <Column header="Комментарий">
        <template #body="{ data: e }"><span class="text-ink70">{{ e.note || '—' }}</span></template>
      </Column>
      <Column header="Сумма" style="width: 190px">
        <template #body="{ data: e }"><span class="num block">{{ money(e.amount) }}</span></template>
      </Column>
      <Column style="width: 56px">
        <template #body="{ data: e }">
          <Button
            label="✕" text rounded severity="danger" size="small" :disabled="busy"
            v-tooltip.top="'Удалить расход'" @click="removeExpense(e.id, e.amount)"
          />
        </template>
      </Column>
    </DataTable>

    <form class="mt-3 flex flex-wrap items-end gap-3" @submit.prevent="addExpense">
      <label style="width: 150px">
        <span class="label">Дата</span>
        <DatePicker v-model="expense.date" date-format="dd.mm.yy" show-icon fluid class="mt-1" />
      </label>
      <label style="width: 190px">
        <span class="label">Категория</span>
        <Select
          v-model="expense.category" :options="categories ?? []"
          option-label="name" option-value="code" fluid class="mt-1"
        />
      </label>
      <label class="flex-1">
        <span class="label">Комментарий</span>
        <InputText v-model="expense.note" placeholder="Необязательно" fluid class="mt-1" />
      </label>
      <label style="width: 170px">
        <span class="label">Сумма</span>
        <InputText
          class="num mt-1" inputmode="numeric" required fluid
          :model-value="expense.amount" @update:model-value="expense.amount = maskMoney(String($event ?? ''))"
        />
      </label>
      <Button type="submit" label="Добавить расход" :loading="busy" />
    </form>

    <div class="mt-3 flex items-center gap-3">
      <Button
        label="Посчитать аутсорс по составу" size="small" severity="secondary" outlined
        :loading="busy" @click="fromItems"
      />
      <span class="text-sm text-ink45">
        Сложит закупочные цены позиций подрядчика и запишет одной строкой.
      </span>
    </div>

    <Transition name="form-error">
      <div v-if="error" class="mt-4">
        <Message severity="error" variant="simple" size="small">{{ error }}</Message>
      </div>
    </Transition>
  </div>
</template>
