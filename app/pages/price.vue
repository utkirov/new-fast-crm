<script setup lang="ts">
import type { PriceItem, PriceGroup } from '~~/shared/types'
import { money } from '~~/shared/format'

definePageMeta({ title: 'Прайс' })

const { user } = useUserSession()
const canEdit = computed(() => user.value?.role === 'director')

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

/** Группа в выпадающем списке: «без группы» — это null, а не пустая строка. */
const groupOptions = computed(() => [
  { id: null as number | null, name: 'Без группы' },
  ...(groups.value ?? []),
])

/** DataTable сама сгруппирует по этому полю — своя раскладка не нужна. */
const rows = computed(() =>
  draft.value.map(i => ({ ...i, group_label: i.group_name ?? 'Без группы' })))

const expanded = ref<Record<number, boolean>>({})
const error = ref('')
const busy = ref(false)

const fresh = reactive({ name: '', unit: 'шт', price: '', group_id: null as number | null })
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

    <DataTable
      v-model:expanded-rows="expanded"
      :value="rows"
      data-key="id"
      row-group-mode="subheader"
      group-rows-by="group_label"
      sort-field="group_label"
      :sort-order="1"
    >
      <template #empty>
        <span class="text-ink70">
          Прайс пуст. Добавьте первую услугу — она появится в выборе позиций заказа.
        </span>
      </template>

      <template #groupheader="{ data }">
        <span class="label">{{ data.group_label }}</span>
      </template>

      <Column expander style="width: 48px" />

      <Column field="name" header="Услуга">
        <template #body="{ data }">
          <InputText v-if="canEdit" v-model="data.name" fluid />
          <span v-else>{{ data.name }}</span>
        </template>
      </Column>

      <Column field="unit" header="Ед." style="width: 110px">
        <template #body="{ data }">
          <InputText v-if="canEdit" v-model="data.unit" fluid />
          <span v-else class="text-ink70">{{ data.unit }}</span>
        </template>
      </Column>

      <Column field="price" header="Розница" style="width: 180px">
        <template #body="{ data }">
          <InputText
            v-if="canEdit" class="num" inputmode="numeric" fluid
            :model-value="data.price"
            @update:model-value="data.price = maskMoney(String($event ?? ''))"
          />
          <span v-else class="num block">{{ money(data.price) }}</span>
        </template>
      </Column>

      <Column header="Тиражи" style="width: 120px">
        <template #body="{ data }">
          <Tag
            :value="data.tiers?.length ? `${data.tiers.length} шт` : 'нет'"
            :severity="data.tiers?.length ? 'success' : 'secondary'"
          />
        </template>
      </Column>

      <Column v-if="canEdit" header="Группа" style="width: 190px">
        <template #body="{ data }">
          <Select
            v-model="data.group_id" :options="groupOptions"
            option-label="name" option-value="id" fluid
          />
        </template>
      </Column>

      <Column v-if="canEdit" style="width: 140px">
        <template #body="{ data }">
          <Button label="Сохранить" size="small" severity="secondary" outlined
                  :loading="busy" @click="save(data)" />
        </template>
      </Column>

      <template #expansion="{ data }">
        <div class="max-w-xl p-2">
          <div class="label mb-3">Тиражи · «от количества — цена за единицу»</div>

          <div v-for="(t, i) in data.tiers" :key="i" class="mb-2 flex items-center gap-2">
            <span class="text-sm text-ink45">от</span>
            <InputText
              class="num" style="width: 110px" inputmode="decimal" :disabled="!canEdit"
              :model-value="t.min_qty"
              @update:model-value="t.min_qty = maskQty(String($event ?? ''))"
            />
            <span class="text-sm text-ink45">{{ data.unit }} —</span>
            <InputText
              class="num" style="width: 150px" inputmode="numeric" :disabled="!canEdit"
              :model-value="t.price"
              @update:model-value="t.price = maskMoney(String($event ?? ''))"
            />
            <span class="text-sm text-ink45">за {{ data.unit }}</span>
            <Button
              v-if="canEdit" severity="danger" text rounded size="small"
              aria-label="Убрать тираж" @click="dropTier(data, Number(i))"
            >✕</Button>
          </div>

          <p v-if="!data.tiers?.length" class="mb-3 text-sm text-ink70">
            Тиражей нет — в заказ идёт розничная цена {{ money(data.price) }}.
          </p>

          <div v-if="canEdit" class="flex gap-2">
            <Button label="Добавить тираж" size="small" severity="secondary" outlined @click="addTier(data)" />
            <Button label="Сохранить тиражи" size="small" :loading="busy" @click="save(data)" />
          </div>
        </div>
      </template>
    </DataTable>

    <Message v-if="error" severity="error" variant="simple" size="small" class="mt-4">{{ error }}</Message>

    <div v-if="canEdit" class="mt-8 grid grid-cols-3 gap-5">
      <form class="p-card-plain col-span-2 p-5" @submit.prevent="addItem">
        <div class="label mb-3">Новая услуга</div>
        <div class="flex items-end gap-3">
          <label class="flex-1">
            <span class="label">Наименование</span>
            <InputText v-model="fresh.name" required placeholder="Печать баннера" fluid class="mt-1" />
          </label>
          <label style="width: 160px">
            <span class="label">Группа</span>
            <Select
              v-model="fresh.group_id" :options="groupOptions"
              option-label="name" option-value="id" fluid class="mt-1"
            />
          </label>
          <label style="width: 90px">
            <span class="label">Ед.</span>
            <InputText v-model="fresh.unit" required placeholder="м²" fluid class="mt-1" />
          </label>
          <label style="width: 150px">
            <span class="label">Розница</span>
            <InputText
              class="num mt-1" inputmode="numeric" required fluid
              :model-value="fresh.price"
              @update:model-value="fresh.price = maskMoney(String($event ?? ''))"
            />
          </label>
          <Button type="submit" label="Добавить" :loading="busy" />
        </div>
        <p class="mt-3 text-xs text-ink45">Тиражи задаются потом, в строке услуги.</p>
      </form>

      <form class="p-card-plain p-5" @submit.prevent="addGroup">
        <div class="label mb-3">Новая группа</div>
        <div class="flex items-end gap-3">
          <label class="flex-1">
            <span class="label">Название</span>
            <InputText v-model="freshGroup" required placeholder="Баннеры" fluid class="mt-1" />
          </label>
          <Button type="submit" label="Создать" :loading="busy" />
        </div>
      </form>
    </div>
  </div>
</template>
