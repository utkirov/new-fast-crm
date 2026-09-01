<script setup lang="ts">
import type { Order, OrderStatus, PriceItem } from '~~/shared/types'
import type { ItemRow } from '~/utils/order'
import { money, date, percent, toIsoDate, fromIsoDate } from '~~/shared/format'

definePageMeta({ title: 'page.order' })

const { t } = useI18n()
const route = useRoute()
const { user } = useUserSession()
const canEdit = computed(() => user.value?.role === 'director' || user.value?.role === 'manager')
const canStepBack = computed(() => user.value?.role === 'director')
const canSeeFinance = computed(() => user.value?.role === 'director' || user.value?.role === 'finance')

/**
 * Отмена — разумное умолчание по открытому вопросу CLAUDE.md, не решённый
 * вопрос заказчика. cancelled_at замораживает заказ: ни статус, ни состав
 * дальше не трогаются — только повтор остаётся доступен, это отдельная,
 * осмысленная операция даже для отменённого заказа.
 */
const isCancelled = computed(() => !!order.value?.cancelled_at)
const canCancel = computed(() =>
  user.value?.role === 'director' && !isCancelled.value && Number(order.value?.status ?? 0) < 40)

const tab = ref<'items' | 'finance' | 'audit'>('items')
const tabs = computed(() => [
  { key: 'items' as const, label: t('order.tabItems') },
  ...(canSeeFinance.value ? [{ key: 'finance' as const, label: t('order.tabFinance') }] : []),
  { key: 'audit' as const, label: t('order.tabAudit') },
])

// Без await — заказ открывают чаще всего кликом из списка или доски,
// и первым делом на экране должен появиться скелет, а не пустота.
const { data: order, refresh } = useFetch<Order>(`/api/orders/${route.params.id}`)
const { data: statuses } = useFetch<OrderStatus[]>('/api/statuses')
const { data: priceItems, refresh: refreshPrice } = useFetch<PriceItem[]>('/api/price')

const error = ref('')
const busy = ref(false)

/**
 * Правка — отдельный режим, а не всегдашнее состояние полей.
 *
 * Заказ открывают десять раз в день, чтобы посмотреть и отметить сделанное.
 * Когда цена и количество всё это время стоят полями ввода, рано или поздно
 * кто-то поправит сумму договора, целясь мимо. Кнопка «Редактировать» стоит
 * ровно один щелчок и убирает целый класс случайностей.
 */
const editing = ref(false)

/** Соседние статусы берём из справочника: шаг задан таблицей, а не арифметикой. */
const at = computed(() => (statuses.value ?? []).findIndex(s => s.code === order.value?.status))
const next = computed(() => statuses.value?.[at.value + 1] ?? null)
const prev = computed(() => statuses.value?.[at.value - 1] ?? null)

const details = reactive({ deadline: null as Date | null, comment: '' })
const rows = ref<ItemRow[]>([])

function resetDraft() {
  const o = order.value
  if (!o) return
  details.deadline = fromIsoDate(o.deadline)
  details.comment = o.comment ?? ''
  rows.value = (o.items ?? []).map((i, n) => ({
    priceItemId: i.price_item_id,
    qty: String(Number(i.qty)),
    price: String(i.price),
    __i: n,
  }))
}
watch(order, resetDraft, { immediate: true })

async function act(fn: () => Promise<unknown>) {
  error.value = ''
  busy.value = true
  try {
    await fn()
    await refresh()
  } catch (e) {
    error.value = apiError(e)
  } finally {
    busy.value = false
  }
}

const setStatus = (status: number) =>
  act(() => $fetch<{ ok: boolean }>(`/api/orders/${route.params.id}/status`, { method: 'PATCH', body: { status } }))

function cancelOrder() {
  if (!confirm(t('order.confirmCancel', { number: order.value!.number }))) return
  return act(() => $fetch<{ ok: boolean }>(`/api/orders/${route.params.id}/cancel`, { method: 'POST' }))
}

/** Сохраняем обе части одной кнопкой — режим правки у них общий. */
const saveAll = () => act(async () => {
  if (itemsDirty.value) {
    await $fetch<{ ok: boolean }>(`/api/orders/${route.params.id}/items`, {
      method: 'PUT', body: { items: toItemsPayload(rows.value) },
    })
  }
  if (detailsDirty.value) {
    await $fetch<{ ok: boolean }>(`/api/orders/${route.params.id}`, {
      method: 'PATCH',
      body: { comment: details.comment, deadline: toIsoDate(details.deadline) },
    })
  }
  editing.value = false
})

function cancelEdit() {
  if (dirty.value && !confirm(t('order.confirmCancelEdit'))) return
  resetDraft()
  editing.value = false
  error.value = ''
}

/**
 * Повтор заказа. Состав копирует сервер — здесь спрашиваем только срок:
 * он у повтора всегда новый, а остальное берётся из исходного заказа.
 */
const repeatOpen = ref(false)
const repeatDeadline = ref<Date | null>(null)
const repeatError = ref('')

/**
 * Списание бонуса — доступно и менеджеру, хотя вкладку «Финансы» он не
 * видит: заказчик прямо попросил менеджера в числе тех, кто может списать.
 * Поэтому кнопка стоит рядом со сведениями о заказе, а не внутри OrderFinance.
 */
const canRedeemBonus = computed(() =>
  user.value?.role === 'director' || user.value?.role === 'finance' || user.value?.role === 'manager')

const bonusOpen = ref(false)
const bonusAmount = ref('')
const bonusError = ref('')

async function redeemBonus() {
  bonusError.value = ''
  busy.value = true
  try {
    await $fetch<{ id: number }>(`/api/orders/${route.params.id}/bonus-redeem`, {
      method: 'POST', body: { amount: unmask(bonusAmount.value) },
    })
    await refresh()
    bonusOpen.value = false
    bonusAmount.value = ''
  } catch (e) {
    bonusError.value = apiError(e)
  } finally {
    busy.value = false
  }
}

async function repeat() {
  repeatError.value = ''
  busy.value = true
  try {
    const { id } = await $fetch<{ id: number, number: string }>(
      `/api/orders/${route.params.id}/repeat`,
      { method: 'POST', body: { deadline: toIsoDate(repeatDeadline.value) } },
    )
    repeatOpen.value = false
    await navigateTo(`/orders/${id}`)
  } catch (e) {
    repeatError.value = apiError(e)
  } finally {
    busy.value = false
  }
}

/**
 * Несохранённое. Уйти со страницы, не нажав «Сохранить», слишком легко —
 * раньше правки просто пропадали.
 */
const itemsDirty = computed(() => {
  // Сравниваем числами, а не строками: маска сумм ставит пробелы разрядов,
  // и «12 000» против «12000» показывало бы правку там, где её нет.
  const key = (item: unknown, qty: unknown, price: unknown) =>
    `${item}:${Number(qty)}:${Number(String(price ?? '').replace(/\s/g, ''))}`

  const saved = (order.value?.items ?? [])
    .map(i => key(i.price_item_id, i.qty, i.price)).join('|')
  const now = rows.value
    .filter(r => r.priceItemId)
    .map(r => key(r.priceItemId, r.qty, r.price)).join('|')
  return saved !== now
})

const detailsDirty = computed(() =>
  !!order.value
  && (toIsoDate(details.deadline) !== String(order.value.deadline).slice(0, 10)
    || details.comment !== (order.value.comment ?? '')))

const dirty = computed(() => itemsDirty.value || detailsDirty.value)

onBeforeRouteLeave(() => dirty.value
  ? confirm(t('order.confirmLeaveDirty'))
  : true)

/** Итоги справа: подписи, значения и то, какие строки выделены. */
const totals = computed(() => {
  const o = order.value
  if (!o) return []
  return [
    { k: t('order.subtotal'), v: money(o.subtotal), strong: false, flag: false, rule: false },
    { k: t('order.discountLine', { percent: percent(o.discount_percent) }), v: `−${money(Number(o.subtotal) - Number(o.total))}`, strong: false, flag: false, rule: false },
    { k: t('common.contractTotal'), v: money(o.total), strong: true, flag: false, rule: true },
    { k: t('order.paidIn'), v: money(o.paid), strong: false, flag: false, rule: false },
    ...(Number(o.bonus_redeemed) > 0
      ? [{ k: t('order.bonusRedeemedLine'), v: `−${money(o.bonus_redeemed)}`, strong: false, flag: false, rule: false }]
      : []),
    { k: t('common.due'), v: money(o.due), strong: true, flag: Number(o.due) > 0, rule: true },
  ]
})
</script>

<template>
  <div v-if="order">
    <div class="label mb-1">
      <NuxtLink to="/orders" class="hover:text-ink">{{ t('nav.orders') }}</NuxtLink>
    </div>

    <!-- Полоса действий: всё, что делают с заказом, собрано в один ряд,
         чтобы до кнопки этапа не приходилось прокручивать страницу. -->
    <div class="p-card-plain mb-4 flex flex-wrap items-center gap-x-7 gap-y-4 px-5 py-4 sm:px-6">
      <div>
        <div class="label">{{ t('page.order') }}</div>
        <div class="num !text-left mt-1 text-2xl font-medium">{{ order.number }}</div>
      </div>

      <div class="hidden h-11 w-px bg-rule sm:block" />

      <!-- Шкала из четырёх клеток шире телефона: пусть едет она, а не карточка.
           Без этого «Выдан» уходил за край и был недостижим. -->
      <div class="min-w-0 max-w-full">
        <div class="label mb-1.5">{{ t('order.stage') }}</div>
        <div class="flex items-center gap-3 overflow-x-auto pb-1">
          <OrderStage :milestone="order.milestone" :code="order.status" large />
        </div>
      </div>

      <div v-if="canEdit && !isCancelled" class="flex gap-2">
        <Button
          v-if="prev && canStepBack" severity="secondary" outlined :disabled="busy"
          :label="'← ' + t('status.' + prev.code)" @click="setStatus(prev.code)"
        />
        <Button v-if="next" :loading="busy" :label="t('status.' + next.code) + ' →'" @click="setStatus(next.code)" />
      </div>

      <div v-if="order.overdue" class="px-3 py-1.5 text-sm" style="color: var(--color-flag); box-shadow: inset 0 0 0 1px var(--color-flag); border-radius: 8px">
        {{ t('order.overdueBadge') }}
      </div>
      <div v-if="isCancelled" class="px-3 py-1.5 text-sm" style="color: var(--color-flag); box-shadow: inset 0 0 0 1px var(--color-flag); border-radius: 8px">
        {{ t('order.cancelledBadge') }}
      </div>

      <div class="flex flex-wrap gap-2 sm:ml-auto">
        <template v-if="canEdit && !isCancelled">
          <Button
            v-if="!editing" :label="t('common.edit')" severity="secondary" outlined
            v-tooltip.top="t('order.editTooltip')"
            @click="editing = true"
          />
          <template v-else>
            <Button :loading="busy" :disabled="!dirty" :label="t('common.save')" @click="saveAll" />
            <Button :label="t('common.cancel')" severity="secondary" text :disabled="busy" @click="cancelEdit" />
          </template>
        </template>
        <Button
          v-if="canEdit && !editing" :label="t('order.repeat')" severity="secondary" outlined
          v-tooltip.top="t('order.repeatTooltip')"
          @click="repeatOpen = true"
        />
        <!-- Просмотр отдельной кнопкой: чек уходит клиенту в мессенджер,
             и перед отправкой его хочется увидеть, а не найти в «Загрузках». -->
        <Button
          as="a" :href="`/api/orders/${order.id}/receipt.pdf?view=1`" target="_blank"
          :label="t('order.receipt')" severity="secondary" outlined
        />
        <Button
          as="a" :href="`/api/orders/${order.id}/receipt.pdf`"
          :label="t('order.download')" severity="secondary" outlined
        />
        <Button
          v-if="canCancel" :label="t('order.cancelOrder')" severity="danger" text :loading="busy"
          v-tooltip.top="t('order.cancelOrderTooltip')"
          @click="cancelOrder"
        />
      </div>
    </div>

    <Dialog v-model:visible="repeatOpen" modal :header="t('order.repeatDialogTitle')" style="width: 26rem">
      <p class="mb-5 text-sm text-ink70">
        {{ t('order.repeatDialogBody') }}
      </p>
      <label class="block">
        <span class="label">{{ t('order.repeatDeadlineLabel') }}</span>
        <DatePicker v-model="repeatDeadline" date-format="dd.mm.yy" show-icon fluid class="mt-1" />
      </label>
      <Transition name="form-error">
        <div v-if="repeatError" class="mt-4">
          <Message severity="error" variant="simple" size="small">{{ repeatError }}</Message>
        </div>
      </Transition>
      <template #footer>
        <Button :label="t('common.cancel')" severity="secondary" outlined @click="repeatOpen = false" />
        <Button
          :loading="busy" :disabled="!repeatDeadline"
          :label="t('order.repeatSubmit')" @click="repeat"
        />
      </template>
    </Dialog>

    <!-- Реструктура: сведения и деньги были узкой колонкой сбоку от
         состава — теперь сводка цифр вынесена плиткам сверху, детали и
         расчёт идут одной строкой во всю ширину, а состав/финансы/журнал
         снизу занимают весь лист, а не две трети. Поля и данные те же. -->
    <div class="tiles mb-4">
      <StatTile icon="money" :label="t('common.contractTotal')" :value="money(order.total)" />
      <StatTile icon="check" :label="t('order.paidIn')" :value="money(order.paid)" />
      <StatTile icon="money" :label="t('common.due')" :value="money(order.due)" :alarm="Number(order.due) > 0" />
      <StatTile
        v-if="Number(order.bonus_redeemed) > 0"
        :label="t('order.bonusRedeemedLine')" :value="money(order.bonus_redeemed)"
      />
    </div>

    <div class="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div class="p-card-plain p-5">
        <div class="label mb-3.5">{{ t('order.details') }}</div>
        <div class="flex flex-col gap-3 text-sm">
          <div class="flex items-baseline gap-3">
            <span class="w-28 flex-none text-ink45">{{ t('common.client') }}</span>
            <ClientContact :order="order" />
          </div>
          <div class="flex items-baseline gap-3">
            <span class="w-28 flex-none text-ink45">{{ t('common.manager') }}</span>
            <span>{{ order.manager_name || t('common.notSet') }}</span>
          </div>
          <div class="flex items-baseline gap-3">
            <span class="w-28 flex-none text-ink45">{{ t('common.created') }}</span>
            <span class="num !text-left">{{ date(order.created_at) }}</span>
          </div>
          <label class="flex items-baseline gap-3">
            <span class="w-28 flex-none text-ink45">{{ t('common.deadline') }}</span>
            <DatePicker
              v-if="editing" v-model="details.deadline" date-format="dd.mm.yy" fluid size="small"
            />
            <span v-else class="num !text-left" :style="order.overdue ? { color: 'var(--color-flag)' } : undefined">
              {{ date(order.deadline) }}
            </span>
          </label>
          <label class="flex items-baseline gap-3">
            <span class="w-28 flex-none text-ink45">{{ t('common.comment') }}</span>
            <InputText v-if="editing" v-model="details.comment" placeholder="—" fluid size="small" />
            <span v-else :class="order.comment ? '' : 'text-ink45'">{{ order.comment || t('common.notSet') }}</span>
          </label>
        </div>
        <p v-if="editing && detailsDirty" class="mt-3 text-xs" style="color: var(--color-flag)">
          {{ t('order.notSaved') }}
        </p>
      </div>

      <div class="p-card-plain overflow-hidden">
        <div class="label px-5 pb-2 pt-4">{{ t('order.money') }}</div>
        <div
          v-for="(t, i) in totals"
          :key="i"
          class="flex items-baseline gap-3 px-5 py-2.5"
          :class="t.rule ? 'border-t border-rule' : ''"
        >
          <span class="text-sm" :class="t.strong ? 'font-medium' : 'text-ink45'">{{ t.k }}</span>
          <span
            class="num ml-auto text-sm"
            :class="t.strong ? 'font-medium' : ''"
            :style="t.flag ? { color: 'var(--color-flag)' } : undefined"
          >{{ t.v }}</span>
        </div>
        <div class="flex flex-col gap-2 p-4 pt-3 sm:flex-row">
          <Button
            v-if="canSeeFinance" fluid :label="t('order.addPayment')" @click="tab = 'finance'"
          />
          <Button
            v-if="canRedeemBonus && Number(order.client_bonus_balance) > 0 && Number(order.due) > 0"
            fluid :label="t('order.redeemBonus')" severity="secondary" outlined
            @click="bonusOpen = true; bonusAmount = ''"
          />
        </div>
      </div>
    </div>

    <div class="p-card-plain overflow-hidden">
      <div class="flex border-b border-rule">
        <button
          v-for="t in tabs"
          :key="t.key"
          class="label px-5 py-4 transition-colors sm:px-6"
          :class="tab === t.key ? '!text-ink' : 'hover:text-ink'"
          :style="tab === t.key ? { boxShadow: 'inset 0 -2px 0 var(--color-ink)' } : undefined"
          @click="tab = t.key"
        >{{ t.label }}</button>
      </div>

      <div class="p-5 sm:p-6">
        <template v-if="tab === 'items'">
          <template v-if="editing">
            <OrderItemsEditor
              v-model="rows" :price-items="priceItems ?? []"
              :disabled="!canEdit" @price-added="() => refreshPrice()"
            />
            <p v-if="itemsDirty" class="mt-4 text-xs" style="color: var(--color-flag)">
              {{ t('order.itemsDirtyHint') }}
            </p>
          </template>
          <OrderChecklist
            v-else
            :order-id="order.id" :items="order.items ?? []" :can-tick="canEdit && !isCancelled"
            @changed="refresh"
          />
        </template>
        <OrderFinance v-else-if="tab === 'finance'" :order-id="order.id" @changed="refresh" />
        <OrderAudit v-else :order-id="order.id" />
      </div>
    </div>

    <Dialog v-model:visible="bonusOpen" modal :header="t('order.bonusDialogTitle')" style="width: 26rem">
      <p class="mb-4 text-sm text-ink70">
        {{ t('order.bonusDialogBody', { balance: money(order.client_bonus_balance), due: money(order.due) }) }}
      </p>
      <label class="block">
        <span class="label">{{ t('order.bonusAmountLabel') }}</span>
        <InputText
          class="num mt-1" inputmode="numeric" fluid autofocus
          :model-value="bonusAmount" @update:model-value="bonusAmount = maskMoney(String($event ?? ''))"
        />
      </label>
      <button
        type="button" class="mt-2 text-xs text-ink45 underline"
        @click="bonusAmount = maskMoney(String(Math.min(Number(order.client_bonus_balance), Number(order.due))))"
      >{{ t('order.redeemMax') }}</button>
      <Transition name="form-error">
        <div v-if="bonusError" class="mt-4">
          <Message severity="error" variant="simple" size="small">{{ bonusError }}</Message>
        </div>
      </Transition>
      <template #footer>
        <Button :label="t('common.cancel')" severity="secondary" outlined @click="bonusOpen = false" />
        <Button :label="t('order.redeemSubmit')" :loading="busy" :disabled="!unmask(bonusAmount)" @click="redeemBonus" />
      </template>
    </Dialog>

    <Transition name="form-error">
      <div v-if="error" class="mt-4">
        <Message severity="error" variant="simple" size="small">{{ error }}</Message>
      </div>
    </Transition>
  </div>

  <!-- Скелет формы заказа: та же полоса действий и та же сетка «состав
       + сведения», просто без данных. Заказ открывают чаще всего кликом
       из списка — пустой экран между переходом и ответом сервера читался
       бы как зависание. -->
  <div v-else aria-hidden="true">
    <div class="p-card-plain mb-4 flex flex-wrap items-center gap-x-7 gap-y-4 px-5 py-4 sm:px-6">
      <div>
        <Skeleton width="4rem" height="0.8rem" class="mb-2" />
        <Skeleton width="9rem" height="1.6rem" />
      </div>
      <div class="hidden h-11 w-px bg-rule sm:block" />
      <Skeleton width="14rem" height="2rem" />
      <Skeleton width="7rem" height="2.5rem" class="sm:ml-auto" />
    </div>

    <div class="tiles mb-4">
      <div v-for="i in 3" :key="i" class="p-card-plain p-4">
        <Skeleton width="5rem" height="0.75rem" class="mb-3" />
        <Skeleton width="7rem" height="1.5rem" />
      </div>
    </div>

    <div class="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div class="p-card-plain p-5">
        <Skeleton v-for="i in 3" :key="i" height="1.25rem" class="mb-3" />
      </div>
      <div class="p-card-plain p-5">
        <Skeleton v-for="i in 4" :key="i" height="1.1rem" class="mb-3" />
      </div>
    </div>

    <div class="p-card-plain p-6">
      <Skeleton v-for="i in 4" :key="i" height="2.75rem" class="mb-3" />
    </div>
  </div>
</template>
