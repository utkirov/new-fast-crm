<script setup lang="ts">
import {
  type OrderFinance, type ExpenseCategory, type Money,
  type PaymentKind, type PaymentMethod,
  PAYMENT_METHODS,
} from '~~/shared/types'
import { money, date, num, toIsoDate } from '~~/shared/format'

const { t } = useI18n()
const props = defineProps<{ orderId: number }>()
const emit = defineEmits<{ changed: [] }>()

const { data: fin, refresh } = await useFetch<OrderFinance>(`/api/orders/${props.orderId}/finance`)
const { data: categories } = await useFetch<ExpenseCategory[]>('/api/expense-categories')

const payment = reactive({ date: null as Date | null, amount: '', method: 'transfer', note: '' })
const expense = reactive({ date: null as Date | null, amount: '', category: 'paper', note: '' })
const refund = reactive({ date: null as Date | null, amount: '', note: '' })

// Select ждёт массив, подписи — из словаря по коду.
const methodOptions = computed(() => PAYMENT_METHODS.map(value => ({ value, label: t('paymentMethod.' + value) })))

/**
 * Тип оплаты не выбирают: первая по заказу — аванс, дальше просто оплата.
 * Ставит его сервер; здесь только подсказываем, что получится, чтобы
 * подпись в таблице не выглядела сюрпризом.
 */
const nextPaymentLabel = computed(() => (fin.value?.payments?.length ? t('finance.addPayment') : t('finance.addPrepay')))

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
 * Возврат денег — разумное умолчание по открытому вопросу CLAUDE.md, не
 * решённый вопрос заказчика. Своя, отдельная от оплат форма и таблица —
 * возврат не тип оплаты, а обратное движение денег.
 */
const addRefund = () => act(async () => {
  await $fetch<{ id: number }>(`/api/orders/${props.orderId}/refunds`, {
    method: 'POST', body: { ...refund, date: toIsoDate(refund.date) },
  })
  Object.assign(refund, { date: null, amount: '', note: '' })
})

const removeRefund = (id: number, amount: Money) => {
  if (!confirm(t('finance.confirmDeleteRefund', { amount: money(amount) }))) return
  return act(() => $fetch(`/api/refunds/${id}`, { method: 'DELETE' }))
}

/**
 * Ошибочную запись надо чем-то убирать: неверная сумма оплаты живёт
 * в накоплении клиента и тянет уровень скидки будущих заказов.
 *
 * Правки на месте нет намеренно — удалить и внести заново дешевле, чем
 * восемь полей ввода в двух таблицах, а в журнале остаются оба события.
 */
const removePayment = (id: number, amount: Money) => {
  if (!confirm(t('finance.confirmDeletePayment', { amount: money(amount) }))) return
  return act(() => $fetch(`/api/payments/${id}`, { method: 'DELETE' }))
}

const removeExpense = (id: number, amount: Money) => {
  if (!confirm(t('finance.confirmDeleteExpense', { amount: money(amount) }))) return
  return act(() => $fetch(`/api/expenses/${id}`, { method: 'DELETE' }))
}

/**
 * Отмена списания бонуса — разумное умолчание, а не решённый вопрос:
 * заказчик просил без отмены вовсе (см. «Открытые вопросы» в CLAUDE.md).
 * Пока сделано симметрично удалению оплаты — тот же приём, тот же класс
 * ошибки («менеджер ошибся суммой»).
 */
const removeBonusRedemption = (id: number, amount: Money) => {
  if (!confirm(t('finance.confirmDeleteBonusRedemption', { amount: money(amount) }))) return
  return act(() => $fetch(`/api/bonus-redemptions/${id}`, { method: 'DELETE' }))
}

/**
 * Расход по аутсорсу считается из состава: у позиций подрядчика есть
 * закупочная цена, и складывать её вручную по семи строкам никто не станет.
 * Запись одна и перезаписывается — состав правят, и кнопка должна давать
 * пересчёт, а не второй расход рядом с первым.
 */
const fromItems = () => {
  if (!confirm(t('finance.confirmCalcOutsource'))) return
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
    <!-- Реструктура: было четырьмя одинаковыми блоками «подпись — таблица —
         форма» подряд без границ между ними — глаз терял, где кончается
         одно и начинается другое. Теперь: сводка плитками, дальше каждый
         раздел в своей карточке, форма добавления — до истории, не после
         (это и есть то, ради чего вкладку открывают чаще всего). -->
    <div class="tiles mb-6">
      <StatTile icon="money" :label="t('finance.spent')" :value="money(fin.spent)" />
      <StatTile icon="money" :label="t('summary.profit')" :value="money(fin.profit)" :alarm="Number(fin.profit) < 0" />
      <StatTile icon="check" :label="t('summary.margin')" :value="marginText" />
      <StatTile icon="alert" :label="t('common.due')" :value="money(fin.due)" :alarm="Number(fin.due) > 0" />
    </div>

    <div class="flex flex-col gap-5">
      <div class="p-card-plain p-5">
        <div class="label mb-3">{{ t('finance.paymentsTitle') }}</div>
        <form class="flex flex-wrap items-end gap-3" @submit.prevent="addPayment">
          <label style="width: 150px">
            <span class="label">{{ t('common.date') }}</span>
            <DatePicker v-model="payment.date" date-format="dd.mm.yy" show-icon fluid class="mt-1" />
          </label>
          <label style="width: 160px">
            <span class="label">{{ t('finance.method') }}</span>
            <Select v-model="payment.method" :options="methodOptions" option-label="label" option-value="value" fluid class="mt-1" />
          </label>
          <label style="width: 170px">
            <span class="label">{{ t('finance.amount') }}</span>
            <InputText
              class="num mt-1" inputmode="numeric" required fluid
              :model-value="payment.amount" @update:model-value="payment.amount = maskMoney(String($event ?? ''))"
            />
          </label>
          <label class="min-w-48 flex-1">
            <span class="label">{{ t('common.comment') }}</span>
            <InputText v-model="payment.note" :placeholder="t('common.optional')" fluid class="mt-1" />
          </label>
          <Button type="submit" :label="nextPaymentLabel" :loading="busy" />
        </form>

        <DataTable :value="fin.payments" data-key="id" class="mt-4">
          <template #empty>
            <span class="text-ink70">{{ t('finance.paymentsEmpty') }}</span>
          </template>
          <Column :header="t('common.date')" style="width: 140px">
            <template #body="{ data: p }"><span class="num !text-left">{{ date(p.date) }}</span></template>
          </Column>
          <Column :header="t('common.type')" style="width: 160px">
            <template #body="{ data: p }">{{ t('paymentKind.' + (p.kind as PaymentKind)) }}</template>
          </Column>
          <Column :header="t('finance.method')" style="width: 150px">
            <template #body="{ data: p }">
              <span class="text-ink70">{{ t('paymentMethod.' + (p.method as PaymentMethod)) }}</span>
            </template>
          </Column>
          <Column :header="t('common.comment')">
            <template #body="{ data: p }">
              <span class="text-ink70">{{ p.note || t('common.notSet') }}</span>
            </template>
          </Column>
          <Column :header="t('finance.amount')" style="width: 190px">
            <template #body="{ data: p }"><span class="num block">{{ money(p.amount) }}</span></template>
          </Column>
          <Column style="width: 56px">
            <template #body="{ data: p }">
              <Button
                label="✕" :aria-label="t('finance.deletePayment')" text rounded severity="danger" size="small" :disabled="busy"
                v-tooltip.top="t('finance.deletePayment')" @click="removePayment(p.id, p.amount)"
              />
            </template>
          </Column>
        </DataTable>
      </div>

      <div class="p-card-plain p-5">
        <div class="label mb-3">{{ t('finance.refunds') }}</div>
        <form class="flex flex-wrap items-end gap-3" @submit.prevent="addRefund">
          <label style="width: 150px">
            <span class="label">{{ t('common.date') }}</span>
            <DatePicker v-model="refund.date" date-format="dd.mm.yy" show-icon fluid class="mt-1" />
          </label>
          <label style="width: 170px">
            <span class="label">{{ t('finance.amount') }}</span>
            <InputText
              class="num mt-1" inputmode="numeric" required fluid
              :model-value="refund.amount" @update:model-value="refund.amount = maskMoney(String($event ?? ''))"
            />
          </label>
          <label class="min-w-48 flex-1">
            <span class="label">{{ t('common.comment') }}</span>
            <InputText v-model="refund.note" :placeholder="t('common.optional')" fluid class="mt-1" />
          </label>
          <Button type="submit" :label="t('finance.addRefund')" severity="secondary" outlined :loading="busy" />
        </form>

        <DataTable :value="fin.refunds" data-key="id" class="mt-4">
          <template #empty>
            <span class="text-ink70">{{ t('finance.refundsEmpty') }}</span>
          </template>
          <Column :header="t('common.date')" style="width: 140px">
            <template #body="{ data: r }"><span class="num !text-left">{{ date(r.date) }}</span></template>
          </Column>
          <Column :header="t('common.comment')">
            <template #body="{ data: r }"><span class="text-ink70">{{ r.note || t('common.notSet') }}</span></template>
          </Column>
          <Column :header="t('finance.amount')" style="width: 190px">
            <template #body="{ data: r }"><span class="num block">{{ money(r.amount) }}</span></template>
          </Column>
          <Column style="width: 56px">
            <template #body="{ data: r }">
              <Button
                label="✕" :aria-label="t('finance.deleteRefund')" text rounded severity="danger" size="small" :disabled="busy"
                v-tooltip.top="t('finance.deleteRefund')" @click="removeRefund(r.id, r.amount)"
              />
            </template>
          </Column>
        </DataTable>
      </div>

      <div v-if="fin.bonus_redemptions.length" class="p-card-plain p-5">
        <div class="label mb-3">{{ t('order.redeemBonus') }}</div>
        <DataTable :value="fin.bonus_redemptions" data-key="id">
          <Column :header="t('common.date')" style="width: 140px">
            <template #body="{ data: b }"><span class="num !text-left">{{ date(b.date) }}</span></template>
          </Column>
          <Column :header="t('finance.amount')" style="width: 190px">
            <template #body="{ data: b }"><span class="num block">{{ money(b.amount) }}</span></template>
          </Column>
          <Column style="width: 56px">
            <template #body="{ data: b }">
              <Button
                label="✕" :aria-label="t('finance.deleteBonusRedemption')" text rounded severity="danger" size="small" :disabled="busy"
                v-tooltip.top="t('finance.deleteBonusRedemption')" @click="removeBonusRedemption(b.id, b.amount)"
              />
            </template>
          </Column>
        </DataTable>
      </div>

      <div class="p-card-plain p-5">
        <div class="label mb-3">{{ t('summary.expenses') }}</div>
        <form class="flex flex-wrap items-end gap-3" @submit.prevent="addExpense">
          <label style="width: 150px">
            <span class="label">{{ t('common.date') }}</span>
            <DatePicker v-model="expense.date" date-format="dd.mm.yy" show-icon fluid class="mt-1" />
          </label>
          <label style="width: 190px">
            <span class="label">{{ t('common.category') }}</span>
            <Select
              v-model="expense.category" :options="(categories ?? []).map(c => ({ code: c.code, name: t('expenseCategory.' + c.code) }))"
              option-label="name" option-value="code" fluid class="mt-1"
            />
          </label>
          <label class="flex-1">
            <span class="label">{{ t('common.comment') }}</span>
            <InputText v-model="expense.note" :placeholder="t('common.optional')" fluid class="mt-1" />
          </label>
          <label style="width: 170px">
            <span class="label">{{ t('finance.amount') }}</span>
            <InputText
              class="num mt-1" inputmode="numeric" required fluid
              :model-value="expense.amount" @update:model-value="expense.amount = maskMoney(String($event ?? ''))"
            />
          </label>
          <Button type="submit" :label="t('finance.addExpense')" :loading="busy" />
        </form>
        <div class="mt-3 flex items-center gap-3">
          <Button
            :label="t('finance.calcOutsource')" size="small" severity="secondary" outlined
            :loading="busy" @click="fromItems"
          />
          <span class="text-sm text-ink45">
            {{ t('finance.calcOutsourceHint') }}
          </span>
        </div>

        <DataTable :value="fin.expenses" data-key="id" class="mt-4">
          <template #empty>
            <span class="text-ink70">
              {{ t('finance.expensesEmpty') }}
            </span>
          </template>
          <Column :header="t('common.date')" style="width: 140px">
            <template #body="{ data: e }"><span class="num !text-left">{{ date(e.date) }}</span></template>
          </Column>
          <Column :header="t('common.category')" style="width: 200px">
            <template #body="{ data: e }">{{ t('expenseCategory.' + e.category) }}</template>
          </Column>
          <Column :header="t('common.comment')">
            <template #body="{ data: e }"><span class="text-ink70">{{ e.note || t('common.notSet') }}</span></template>
          </Column>
          <Column :header="t('finance.amount')" style="width: 190px">
            <template #body="{ data: e }"><span class="num block">{{ money(e.amount) }}</span></template>
          </Column>
          <Column style="width: 56px">
            <template #body="{ data: e }">
              <Button
                label="✕" :aria-label="t('finance.deleteExpense')" text rounded severity="danger" size="small" :disabled="busy"
                v-tooltip.top="t('finance.deleteExpense')" @click="removeExpense(e.id, e.amount)"
              />
            </template>
          </Column>
        </DataTable>
      </div>
    </div>

    <Transition name="form-error">
      <div v-if="error" class="mt-4">
        <Message severity="error" variant="simple" size="small">{{ error }}</Message>
      </div>
    </Transition>
  </div>
</template>
