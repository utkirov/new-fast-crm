<script setup lang="ts">
import type { Client, PriceItem } from '~~/shared/types'
import type { ItemRow } from '~/utils/order'
import { money, percent } from '~~/shared/format'

definePageMeta({ title: 'Новый заказ' })

const { data: clients } = await useFetch<Client[]>('/api/clients')
const { data: priceItems } = await useFetch<PriceItem[]>('/api/price')

const clientId = ref<number | null>(null)
const deadline = ref('')
const comment = ref('')
const rows = ref<ItemRow[]>([{ priceItemId: null, qty: '1', price: '' }])

const client = computed(() => clients.value?.find(c => c.id === clientId.value) ?? null)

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
        deadline: deadline.value,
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
  <form class="max-w-5xl" @submit.prevent="create">
    <div class="label mb-1">
      <NuxtLink to="/orders" class="hover:text-ink">Заказы</NuxtLink>
    </div>
    <h1 class="mb-6 text-2xl font-medium">Новый заказ</h1>

    <div class="sheet mb-6 border border-rule p-6">
      <div class="grid grid-cols-3 gap-5">
        <label class="block">
          <span class="label">Клиент</span>
          <select v-model.number="clientId" class="input mt-1" required>
            <option :value="null" disabled>Выберите клиента</option>
            <option v-for="c in clients" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
          <span v-if="client" class="mt-1 block text-xs text-ink45">
            Скидка клиента {{ percent(client.discount) }} — она зафиксируется в заказе.
          </span>
          <NuxtLink v-else to="/clients/new" class="mt-1 block text-xs text-ink45 underline">
            Нужного клиента нет? Заведите его.
          </NuxtLink>
        </label>

        <label class="block">
          <span class="label">Срок готовности</span>
          <input v-model="deadline" type="date" class="input mt-1" required>
        </label>

        <label class="block">
          <span class="label">Комментарий</span>
          <input v-model="comment" class="input mt-1" placeholder="Необязательно">
        </label>
      </div>
    </div>

    <div class="sheet border border-rule p-6">
      <div class="label mb-4">Состав</div>
      <OrderItemsEditor v-model="rows" :price-items="priceItems ?? []" />
    </div>

    <div class="mt-6 flex items-start justify-between gap-6">
      <div>
        <p v-if="error" class="mb-3 text-sm text-flag">{{ error }}</p>
        <div class="flex gap-3">
          <button type="submit" class="btn" :disabled="busy">
            {{ busy ? 'Создаём…' : 'Создать заказ' }}
          </button>
          <NuxtLink to="/orders" class="btn-ghost">Отмена</NuxtLink>
        </div>
      </div>

      <table class="sheet border border-rule text-sm" style="width: 320px">
        <tbody>
          <tr>
            <td class="px-4 py-2 text-ink45">Сумма позиций</td>
            <td class="num px-4 py-2">{{ money(subtotal) }}</td>
          </tr>
          <tr>
            <td class="px-4 py-2 text-ink45">Скидка {{ percent(client?.discount ?? 0) }}</td>
            <td class="num px-4 py-2">−{{ money(subtotal - total) }}</td>
          </tr>
          <tr class="border-t border-ink">
            <td class="px-4 py-2 font-medium">К оплате</td>
            <td class="num px-4 py-2 font-medium">{{ money(total) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </form>
</template>
