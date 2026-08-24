<script setup lang="ts">
import type { Order, OrderStatus, PriceItem } from '~~/shared/types'
import type { ItemRow } from '~/utils/order'
import { money, date, dateInput, percent } from '~~/shared/format'

definePageMeta({ title: 'Заказ' })

const route = useRoute()
const { user } = useUserSession()
const canEdit = computed(() => user.value?.role === 'director' || user.value?.role === 'manager')
const canStepBack = computed(() => user.value?.role === 'director')
const canSeeFinance = computed(() => user.value?.role === 'director' || user.value?.role === 'finance')

// Вкладка «Финансы» скрыта от менеджера, но защищает его не это, а роль на роуте.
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
const codes = computed(() => (statuses.value ?? []).map(s => s.code))
const at = computed(() => codes.value.indexOf(order.value?.status ?? -1))
const next = computed(() => statuses.value?.[at.value + 1] ?? null)
const prev = computed(() => statuses.value?.[at.value - 1] ?? null)

const details = reactive({ deadline: '', comment: '' })
const rows = ref<ItemRow[]>([])

watch(order, o => {
  if (!o) return
  details.deadline = dateInput(o.deadline)
  details.comment = o.comment ?? ''
  rows.value = (o.items ?? []).map(i => ({
    priceItemId: i.price_item_id,
    qty: String(Number(i.qty)),
    price: String(i.price),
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
  act(() => $fetch<{ ok: boolean }>(`/api/orders/${route.params.id}`, { method: 'PATCH', body: details }))

const saveItems = () =>
  act(() => $fetch<{ ok: boolean }>(`/api/orders/${route.params.id}/items`, {
    method: 'PUT', body: { items: toItemsPayload(rows.value) },
  }))
</script>

<template>
  <div v-if="order" class="max-w-5xl">
    <div class="label mb-1">
      <NuxtLink to="/orders" class="hover:text-ink">Заказы</NuxtLink>
    </div>
    <div class="mb-6 flex items-end justify-between gap-4">
      <h1 class="num !text-left text-2xl font-medium">{{ order.number }}</h1>
      <a :href="`/api/orders/${order.id}/receipt.pdf`" class="btn-ghost">Скачать чек</a>
    </div>

    <div class="sheet mb-6 flex flex-wrap items-center gap-8 border border-rule px-6 py-5">
      <div>
        <div class="label mb-2">Статус</div>
        <div class="flex items-center gap-3">
          <StatusStrip :milestone="order.milestone" large />
          <span class="text-lg">{{ order.status_name }}</span>
        </div>
      </div>

      <div v-if="canEdit" class="flex gap-2 self-end">
        <button v-if="prev && canStepBack" class="btn-ghost" :disabled="busy" @click="setStatus(prev.code)">
          ← {{ prev.name }}
        </button>
        <button v-if="next" class="btn" :disabled="busy" @click="setStatus(next.code)">
          {{ next.name }} →
        </button>
      </div>

      <div v-if="order.overdue" class="ml-auto self-center px-3 py-1 text-sm" style="color: var(--color-flag); box-shadow: inset 0 0 0 1px var(--color-flag)">
        Просрочен
      </div>
    </div>

    <div class="mb-6 grid grid-cols-3 gap-6">
      <div class="sheet col-span-2 border border-rule p-6">
        <div class="grid grid-cols-2 gap-5">
          <div>
            <div class="label">Клиент</div>
            <NuxtLink :to="`/clients/${order.client_id}`" class="mt-1 block underline decoration-rule underline-offset-4 hover:decoration-ink">
              {{ order.client_name }}
            </NuxtLink>
          </div>
          <div>
            <div class="label">Менеджер</div>
            <div class="mt-1">{{ order.manager_name || '—' }}</div>
          </div>
          <label class="block">
            <span class="label">Срок готовности</span>
            <input v-model="details.deadline" type="date" class="input mt-1" :disabled="!canEdit">
          </label>
          <div>
            <div class="label">Создан</div>
            <div class="num !text-left mt-1">{{ date(order.created_at) }}</div>
          </div>
          <label class="col-span-2 block">
            <span class="label">Комментарий</span>
            <input v-model="details.comment" class="input mt-1" :disabled="!canEdit">
          </label>
        </div>
        <button v-if="canEdit" class="btn-ghost mt-5" :disabled="busy" @click="saveDetails">
          Сохранить срок и комментарий
        </button>
      </div>

      <table class="sheet self-start border border-rule text-sm">
        <tbody>
          <tr>
            <td class="px-4 py-2 text-ink45">Сумма позиций</td>
            <td class="num px-4 py-2">{{ money(order.subtotal) }}</td>
          </tr>
          <tr>
            <td class="px-4 py-2 text-ink45">Скидка {{ percent(order.discount_percent) }}</td>
            <td class="num px-4 py-2">−{{ money(Number(order.subtotal) - Number(order.total)) }}</td>
          </tr>
          <tr class="border-t border-ink">
            <td class="px-4 py-2 font-medium">Сумма договора</td>
            <td class="num px-4 py-2 font-medium">{{ money(order.total) }}</td>
          </tr>
          <tr>
            <td class="px-4 py-2 text-ink45">Поступило</td>
            <td class="num px-4 py-2">{{ money(order.paid) }}</td>
          </tr>
          <tr class="border-t border-rule">
            <td class="px-4 py-2 font-medium">Остаток к оплате</td>
            <td class="num px-4 py-2 font-medium">{{ money(order.due) }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="sheet border border-rule">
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
          <button v-if="canEdit" class="btn mt-5" :disabled="busy" @click="saveItems">
            {{ busy ? 'Сохраняем…' : 'Сохранить состав' }}
          </button>
        </template>
        <OrderFinance v-else :order-id="order.id" @changed="refresh" />
      </div>
    </div>

    <p v-if="error" class="mt-4 text-sm text-flag">{{ error }}</p>
  </div>
</template>
