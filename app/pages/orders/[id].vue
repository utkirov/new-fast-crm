<script setup lang="ts">
import type { Order, OrderStatus, PriceItem } from '~~/shared/types'
import type { ItemRow } from '~/utils/order'
import { money, date, percent, toIsoDate, fromIsoDate } from '~~/shared/format'

definePageMeta({ title: 'Заказ' })

const route = useRoute()
const { user } = useUserSession()
const canEdit = computed(() => user.value?.role === 'director' || user.value?.role === 'manager')
const canStepBack = computed(() => user.value?.role === 'director')
const canSeeFinance = computed(() => user.value?.role === 'director' || user.value?.role === 'finance')

const tab = ref<'items' | 'finance'>('items')
const tabs = computed(() => [
  { key: 'items' as const, label: 'Состав' },
  ...(canSeeFinance.value ? [{ key: 'finance' as const, label: 'Финансы' }] : []),
])

const { data: order, refresh } = await useFetch<Order>(`/api/orders/${route.params.id}`)
const { data: statuses } = await useFetch<OrderStatus[]>('/api/statuses')
const { data: priceItems } = await useFetch<PriceItem[]>('/api/price')

const error = ref('')
const busy = ref(false)

/** Соседние статусы берём из справочника: шаг задан таблицей, а не арифметикой. */
const at = computed(() => (statuses.value ?? []).findIndex(s => s.code === order.value?.status))
const next = computed(() => statuses.value?.[at.value + 1] ?? null)
const prev = computed(() => statuses.value?.[at.value - 1] ?? null)

const details = reactive({ deadline: null as Date | null, comment: '' })
const rows = ref<ItemRow[]>([])

watch(order, o => {
  if (!o) return
  details.deadline = fromIsoDate(o.deadline)
  details.comment = o.comment ?? ''
  rows.value = (o.items ?? []).map((i, n) => ({
    priceItemId: i.price_item_id,
    qty: String(Number(i.qty)),
    price: String(i.price),
    __i: n,
  }))
}, { immediate: true })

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

const saveDetails = () =>
  act(() => $fetch<{ ok: boolean }>(`/api/orders/${route.params.id}`, {
    method: 'PATCH',
    body: { comment: details.comment, deadline: toIsoDate(details.deadline) },
  }))

const saveItems = () =>
  act(() => $fetch<{ ok: boolean }>(`/api/orders/${route.params.id}/items`, {
    method: 'PUT', body: { items: toItemsPayload(rows.value) },
  }))

/** Итоги справа: подписи, значения и то, какие строки выделены. */
const totals = computed(() => {
  const o = order.value
  if (!o) return []
  return [
    { k: 'Сумма позиций', v: money(o.subtotal), strong: false, flag: false, rule: false },
    { k: `Скидка ${percent(o.discount_percent)}`, v: `−${money(Number(o.subtotal) - Number(o.total))}`, strong: false, flag: false, rule: false },
    { k: 'Сумма договора', v: money(o.total), strong: true, flag: false, rule: true },
    { k: 'Поступило', v: money(o.paid), strong: false, flag: false, rule: false },
    { k: 'Остаток к оплате', v: money(o.due), strong: true, flag: Number(o.due) > 0, rule: true },
  ]
})
</script>

<template>
  <div v-if="order">
    <div class="label mb-1">
      <NuxtLink to="/orders" class="hover:text-ink">Заказы</NuxtLink>
    </div>

    <!-- Полоса действий: всё, что делают с заказом, собрано в один ряд,
         чтобы до кнопки этапа не приходилось прокручивать страницу. -->
    <div class="p-card-plain mb-4 flex flex-wrap items-center gap-7 px-6 py-4">
      <div>
        <div class="label">Заказ</div>
        <div class="num !text-left mt-1 text-2xl font-medium">{{ order.number }}</div>
      </div>

      <div class="h-11 w-px bg-rule" />

      <div>
        <div class="label mb-1.5">Этап</div>
        <div class="flex items-center gap-3">
          <OrderStage :milestone="order.milestone" :name="order.status_name" large />
        </div>
      </div>

      <div v-if="canEdit" class="flex gap-2">
        <Button
          v-if="prev && canStepBack" severity="secondary" outlined :disabled="busy"
          :label="`← ${prev.name}`" @click="setStatus(prev.code)"
        />
        <Button v-if="next" :loading="busy" :label="`${next.name} →`" @click="setStatus(next.code)" />
      </div>

      <div v-if="order.overdue" class="px-3 py-1.5 text-sm" style="color: var(--color-flag); box-shadow: inset 0 0 0 1px var(--color-flag); border-radius: 8px">
        Просрочен
      </div>

      <Button
        as="a" :href="`/api/orders/${order.id}/receipt.pdf`"
        label="Скачать чек" severity="secondary" outlined class="ml-auto"
      />
    </div>

    <div class="grid gap-4" style="grid-template-columns: minmax(0, 1fr) 360px">
      <div class="p-card-plain overflow-hidden">
        <div class="flex border-b border-rule">
          <button
            v-for="t in tabs"
            :key="t.key"
            class="label px-6 py-4 transition-colors"
            :class="tab === t.key ? '!text-ink' : 'hover:text-ink'"
            :style="tab === t.key ? { boxShadow: 'inset 0 -2px 0 var(--color-ink)' } : undefined"
            @click="tab = t.key"
          >{{ t.label }}</button>
        </div>

        <div class="p-6">
          <template v-if="tab === 'items'">
            <OrderItemsEditor v-model="rows" :price-items="priceItems ?? []" :disabled="!canEdit" />
            <Button
              v-if="canEdit" class="mt-5" :loading="busy"
              :label="busy ? 'Сохраняем…' : 'Сохранить состав'" @click="saveItems"
            />
          </template>
          <OrderFinance v-else :order-id="order.id" @changed="refresh" />
        </div>
      </div>

      <div class="flex flex-col gap-4">
        <div class="p-card-plain p-5">
          <div class="label mb-3.5">Сведения</div>
          <div class="flex flex-col gap-3 text-sm">
            <div class="flex items-baseline gap-3">
              <span class="w-28 flex-none text-ink45">Клиент</span>
              <NuxtLink :to="`/clients/${order.client_id}`" class="underline decoration-rule underline-offset-4 hover:decoration-ink">
                {{ order.client_name }}
              </NuxtLink>
            </div>
            <div class="flex items-baseline gap-3">
              <span class="w-28 flex-none text-ink45">Менеджер</span>
              <span>{{ order.manager_name || '—' }}</span>
            </div>
            <div class="flex items-baseline gap-3">
              <span class="w-28 flex-none text-ink45">Создан</span>
              <span class="num !text-left">{{ date(order.created_at) }}</span>
            </div>
            <label class="flex items-baseline gap-3">
              <span class="w-28 flex-none text-ink45">Срок</span>
              <DatePicker v-model="details.deadline" date-format="dd.mm.yy" :disabled="!canEdit" fluid size="small" />
            </label>
            <label class="flex items-baseline gap-3">
              <span class="w-28 flex-none text-ink45">Комментарий</span>
              <InputText v-model="details.comment" :disabled="!canEdit" placeholder="—" fluid size="small" />
            </label>
          </div>
          <Button
            v-if="canEdit" class="mt-4" size="small" severity="secondary" outlined
            :loading="busy" label="Сохранить" @click="saveDetails"
          />
        </div>

        <div class="p-card-plain overflow-hidden">
          <div class="label px-5 pb-2 pt-4">Деньги по заказу</div>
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
          <div class="p-4 pt-3">
            <Button
              v-if="canSeeFinance" fluid label="Внести оплату" @click="tab = 'finance'"
            />
          </div>
        </div>
      </div>
    </div>

    <Message v-if="error" severity="error" variant="simple" size="small" class="mt-4">{{ error }}</Message>
  </div>
</template>
