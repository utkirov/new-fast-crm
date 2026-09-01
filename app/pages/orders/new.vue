<script setup lang="ts">
import type { Client, PriceItem } from '~~/shared/types'
import type { ItemRow } from '~/utils/order'
import { money, percent, toIsoDate } from '~~/shared/format'

definePageMeta({ title: 'page.newOrder' })

const { t } = useI18n()
const route = useRoute()
const { data: clients } = await useFetch<Client[]>('/api/clients')
const { data: priceItems } = await useFetch<PriceItem[]>('/api/price')
// «Сегодня» с сервера: по этой же дате считается просрочка.
const { data: period } = await useFetch<{ from: string, to: string }>('/api/period')

/** Отключённого клиента в новый заказ не предлагаем — за этим его и отключают. */
const activeClients = computed(() => (clients.value ?? []).filter(c => c.active))

// С карточки клиента приходят по ссылке /orders/new?clientId=7.
const clientId = ref<number | null>(Number(route.query.clientId) || null)
const deadline = ref<Date | null>(null)
const comment = ref('')
const rows = ref<ItemRow[]>([{ priceItemId: null, qty: '1', price: '' }])

const client = computed(() => clients.value?.find(c => c.id === clientId.value) ?? null)

/**
 * Срок в прошлом не запрещаем — задним числом заводят настоящие заказы, —
 * но говорим вслух: иначе заказ молча создаётся сразу просроченным.
 */
const deadlinePast = computed(() => {
  const d = toIsoDate(deadline.value)
  return !!d && !!period.value && d < period.value.to
})

// Скидку не отправляем: её ставит триггер по клиенту. Здесь только предпросмотр.
const subtotal = computed(() => itemsSubtotal(rows.value))
const total = computed(() =>
  Math.round(subtotal.value * (1 - (client.value?.discount ?? 0) / 100)),
)

const error = ref('')
const busy = ref(false)

async function create() {
  error.value = ''
  busy.value = true
  try {
    const { id } = await $fetch<{ id: number }>('/api/orders', {
      method: 'POST',
      body: {
        clientId: clientId.value,
        deadline: toIsoDate(deadline.value),
        comment: comment.value,
        items: toItemsPayload(rows.value),
      },
    })
    await navigateTo(`/orders/${id}`)
  } catch (e) {
    error.value = apiError(e)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <!-- Реструктура: сумма и кнопка «Создать» были ниже редактора состава —
       на длинном составе до них приходилось долго прокручивать. Теперь
       сумма и кнопки — прилипающая колонка справа, состав слева и во
       весь рост. То же поведение, тот же расчёт, просто не в самом низу. -->
  <form class="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_320px]" @submit.prevent="create">
    <div class="flex flex-col gap-5">
      <div class="label mb-1">
        <NuxtLink to="/orders" class="hover:text-ink">{{ t('nav.orders') }}</NuxtLink>
      </div>
      <h1 class="-mt-4 text-2xl font-medium">{{ t('page.newOrder') }}</h1>

      <div class="p-card-plain p-6">
        <div class="grid grid-cols-1 gap-5 sm:grid-cols-3">
          <label class="block">
            <span class="label">{{ t('common.client') }}</span>
            <Select
              v-model="clientId" :options="activeClients" option-label="name" option-value="id"
              :placeholder="t('orders.selectClient')" filter fluid class="mt-1"
            />
            <span v-if="client" class="mt-1 block text-xs text-ink45">
              {{ t('orders.clientDiscountHint', { percent: percent(client.discount) }) }}
            </span>
            <NuxtLink v-else to="/clients/new" class="mt-1 block text-xs text-ink45 underline">
              {{ t('orders.noClientHint') }}
            </NuxtLink>
          </label>

          <label class="block">
            <span class="label">{{ t('orders.readyDeadline') }}</span>
            <DatePicker v-model="deadline" date-format="dd.mm.yy" show-icon fluid class="mt-1" />
            <span v-if="deadlinePast" class="mt-1 block text-xs" style="color: var(--color-flag)">
              {{ t('orders.deadlinePastHint') }}
            </span>
          </label>

          <label class="block">
            <span class="label">{{ t('common.comment') }}</span>
            <InputText v-model="comment" :placeholder="t('common.optional')" fluid class="mt-1" />
          </label>
        </div>
      </div>

      <div class="p-card-plain p-6">
        <div class="label mb-4">{{ t('order.tabItems') }}</div>
        <OrderItemsEditor v-model="rows" :price-items="priceItems ?? []" />
      </div>
    </div>

    <div class="flex flex-col gap-4 xl:sticky xl:top-4 xl:self-start">
      <div class="p-card-plain overflow-hidden">
        <div class="label px-5 pb-2 pt-4">{{ t('order.money') }}</div>
        <div class="flex items-baseline gap-3 px-5 py-2.5">
          <span class="text-sm text-ink45">{{ t('order.subtotal') }}</span>
          <span class="num ml-auto text-sm">{{ money(subtotal) }}</span>
        </div>
        <div class="flex items-baseline gap-3 px-5 py-2.5">
          <span class="text-sm text-ink45">{{ t('order.discountLine', { percent: percent(client?.discount ?? 0) }) }}</span>
          <span class="num ml-auto text-sm">−{{ money(subtotal - total) }}</span>
        </div>
        <div class="flex items-baseline gap-3 border-t border-rule px-5 py-2.5">
          <span class="text-sm font-medium">{{ t('common.payable') }}</span>
          <span class="num ml-auto text-sm font-medium">{{ money(total) }}</span>
        </div>
      </div>

      <Transition name="form-error">
        <div v-if="error">
          <Message severity="error" variant="simple" size="small">{{ error }}</Message>
        </div>
      </Transition>

      <div class="flex flex-col gap-2">
        <Button type="submit" fluid :loading="busy" :label="busy ? t('orders.creating') : t('orders.create')" />
        <Button :label="t('common.cancel')" severity="secondary" outlined fluid as="router-link" to="/orders" />
      </div>
    </div>
  </form>
</template>
