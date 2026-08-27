<script setup lang="ts">
import type { PriceItem, PriceGroup } from '~~/shared/types'
import { money, num } from '~~/shared/format'

definePageMeta({ title: 'Прайс' })

const { user } = useUserSession()
const canEdit = computed(() => user.value === null ? false : user.value.role === 'director')

// Директор видит и архивные позиции: их цены всё ещё стоят в старых заказах.
const { data: items, refresh } = await useFetch<PriceItem[]>('/api/price', {
  query: { all: computed(() => (canEdit.value ? '1' : '')) },
})
const { data: groups, refresh: refreshGroups } = await useFetch<PriceGroup[]>('/api/price-groups')

const draft = ref<PriceItem[]>([])
watch(items, v => {
  // Из базы числа приходят без разрядов — сразу приводим к виду маски,
  // иначе поле выглядит иначе до первого нажатия клавиши.
  draft.value = (v ?? []).map(i => ({
    ...i,
    price: maskMoney(String(i.price)),
    tiers: (i.tiers ?? []).map(t => ({
      min_qty: String(Number(t.min_qty)),
      price: maskMoney(String(t.price)),
    })),
  }))
}, { immediate: true })

/** Разложить по группам в том же порядке, что пришёл с сервера. */
const sections = computed(() => {
  const by = new Map<string, PriceItem[]>()
  for (const i of draft.value) {
    const key = i.group_name ?? 'Без группы'
    if (!by.has(key)) by.set(key, [])
    by.get(key)!.push(i)
  }
  return [...by.entries()].map(([name, list]) => ({ name, list }))
})

const open = ref<number | null>(null)
const error = ref('')
const busy = ref(false)

const fresh = reactive({ name: '', unit: 'шт', price: '', group_id: '' })
const freshGroup = ref('')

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

const save = (row: PriceItem) => act(() =>
  $fetch<{ ok: boolean }>(`/api/price/${row.id}`, { method: 'PATCH', body: row }))

const addItem = () => act(async () => {
  await $fetch<{ id: number }>('/api/price', { method: 'POST', body: { ...fresh } })
  Object.assign(fresh, { name: '', unit: 'шт', price: '', group_id: fresh.group_id })
})

const addGroup = () => act(async () => {
  await $fetch<{ id: number }>('/api/price-groups', { method: 'POST', body: { name: freshGroup.value } })
  freshGroup.value = ''
  await refreshGroups()
})

const addTier = (row: PriceItem) => row.tiers!.push({ min_qty: '', price: '' })
const dropTier = (row: PriceItem, i: number) => row.tiers!.splice(i, 1)
</script>

<template>
  <div class="max-w-6xl">
    <div class="mb-6">
      <div class="label mb-1">Справочник</div>
      <h1 class="text-2xl font-medium">Прайс</h1>
      <p class="mt-2 max-w-prose text-sm text-ink70">
        Услуги сгруппированы. У позиции есть розничная цена и, если нужно, сетка
        тиражей: «от такого количества — такая цена за единицу». Есть тиражи —
        в заказ подставится цена по тиражу, нет — розничная.
      </p>
    </div>

    <div v-for="s in sections" :key="s.name" class="mb-7">
      <div class="label mb-2">{{ s.name }}</div>
      <table class="tbl">
        <thead>
          <tr>
            <th>Услуга</th>
            <th style="width: 100px">Ед.</th>
            <th class="num" style="width: 170px">Розница</th>
            <th style="width: 160px">Тиражи</th>
            <th v-if="canEdit" style="width: 170px">Группа</th>
            <th v-if="canEdit" style="width: 130px" />
          </tr>
        </thead>
        <tbody>
          <template v-for="row in s.list" :key="row.id">
            <tr>
              <template v-if="canEdit">
                <td><input v-model="row.name" class="input"></td>
                <td><input v-model="row.unit" class="input"></td>
                <td>
                  <input
                    class="input num" inputmode="numeric"
                    :value="row.price" @input="row.price = maskMoney(($event.target as HTMLInputElement).value)"
                  >
                </td>
              </template>
              <template v-else>
                <td>{{ row.name }}</td>
                <td class="text-ink70">{{ row.unit }}</td>
                <td class="num">{{ money(row.price) }}</td>
              </template>

              <td>
                <button
                  type="button" class="text-sm"
                  :class="row.tiers?.length ? 'text-spot' : 'text-ink45 hover:text-ink'"
                  @click="open = open === row.id ? null : row.id"
                >
                  {{ row.tiers?.length ? `${row.tiers.length} шт` : 'нет' }}
                  <span class="text-xs">{{ open === row.id ? '▲' : '▼' }}</span>
                </button>
              </td>

              <td v-if="canEdit">
                <select v-model="row.group_id" class="input">
                  <option :value="null">Без группы</option>
                  <option v-for="g in groups" :key="g.id" :value="g.id">{{ g.name }}</option>
                </select>
              </td>
              <td v-if="canEdit">
                <button class="btn-ghost !px-3 !py-1.5" :disabled="busy" @click="save(row)">Сохранить</button>
              </td>
            </tr>

            <tr v-if="open === row.id">
              <td :colspan="canEdit ? 6 : 4" class="bg-paper">
                <div class="max-w-lg">
                  <div class="label mb-2">Тиражи · «от количества — цена за единицу»</div>
                  <div v-for="(t, i) in row.tiers" :key="i" class="mb-2 flex items-center gap-2">
                    <span class="text-sm text-ink45">от</span>
                    <input
                      class="input num" style="width: 110px" inputmode="decimal" :disabled="!canEdit"
                      :value="t.min_qty" @input="t.min_qty = maskQty(($event.target as HTMLInputElement).value)"
                    >
                    <span class="text-sm text-ink45">{{ row.unit }} —</span>
                    <input
                      class="input num" style="width: 150px" inputmode="numeric" :disabled="!canEdit"
                      :value="t.price" @input="t.price = maskMoney(($event.target as HTMLInputElement).value)"
                    >
                    <span class="text-sm text-ink45">за {{ row.unit }}</span>
                    <button v-if="canEdit" type="button" class="text-ink45 hover:text-flag" @click="dropTier(row, i)">✕</button>
                  </div>
                  <p v-if="!row.tiers?.length" class="mb-2 text-sm text-ink70">
                    Тиражей нет — в заказ идёт розничная цена {{ money(row.price) }}.
                  </p>
                  <div v-if="canEdit" class="flex gap-2">
                    <button type="button" class="btn-ghost !px-3 !py-1.5" @click="addTier(row)">Добавить тираж</button>
                    <button class="btn !px-3 !py-1.5" :disabled="busy" @click="save(row)">Сохранить тиражи</button>
                  </div>
                </div>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>

    <p v-if="!draft.length" class="text-ink70">
      Прайс пуст. Добавьте первую услугу — она появится в выборе позиций заказа.
    </p>
    <p v-if="error" class="mt-4 text-sm text-flag">{{ error }}</p>

    <div v-if="canEdit" class="mt-8 grid grid-cols-3 gap-5">
      <form class="card col-span-2 p-5" @submit.prevent="addItem">
        <div class="label mb-3">Новая услуга</div>
        <div class="flex items-end gap-3">
          <label class="flex-1">
            <span class="label">Наименование</span>
            <input v-model="fresh.name" class="input mt-1" required placeholder="Печать баннера">
          </label>
          <label style="width: 150px">
            <span class="label">Группа</span>
            <select v-model="fresh.group_id" class="input mt-1">
              <option value="">Без группы</option>
              <option v-for="g in groups" :key="g.id" :value="g.id">{{ g.name }}</option>
            </select>
          </label>
          <label style="width: 90px">
            <span class="label">Ед.</span>
            <input v-model="fresh.unit" class="input mt-1" required placeholder="м²">
          </label>
          <label style="width: 150px">
            <span class="label">Розница</span>
            <input
              class="input num mt-1" inputmode="numeric" required
              :value="fresh.price" @input="fresh.price = maskMoney(($event.target as HTMLInputElement).value)"
            >
          </label>
          <button type="submit" class="btn" :disabled="busy">Добавить</button>
        </div>
        <p class="mt-3 text-xs text-ink45">Тиражи задаются потом, в строке услуги.</p>
      </form>

      <form class="card p-5" @submit.prevent="addGroup">
        <div class="label mb-3">Новая группа</div>
        <div class="flex items-end gap-3">
          <label class="flex-1">
            <span class="label">Название</span>
            <input v-model="freshGroup" class="input mt-1" required placeholder="Баннеры">
          </label>
          <button type="submit" class="btn" :disabled="busy">Создать</button>
        </div>
      </form>
    </div>
  </div>
</template>
