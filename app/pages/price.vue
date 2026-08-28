<script setup lang="ts">
import type { PriceItem, PriceGroup } from '~~/shared/types'

definePageMeta({ title: 'Прайс' })

const { user } = useUserSession()
const canEdit = computed(() => user.value?.role === 'director')
// Закупочная цена — то же, что расход и прибыль: менеджеру её не отдаёт сервер,
// здесь только не рисуем пустые колонки.
const canSeeCost = computed(() => user.value?.role === 'director' || user.value?.role === 'finance')

// Директор видит и архивные позиции: их цены всё ещё стоят в старых заказах.
const { data: items, refresh } = await useFetch<PriceItem[]>('/api/price', {
  query: { all: computed(() => (canEdit.value ? '1' : '')) },
})
const { data: groups, refresh: refreshGroups } = await useFetch<PriceGroup[]>('/api/price-groups')

/**
 * Черновик: числа из базы приходят без разрядов, сразу приводим их к виду
 * маски — иначе поле выглядит иначе до первого нажатия клавиши.
 */
let key = 0
const toDraft = (i: PriceItem): PriceItem => ({
  ...i,
  price: maskMoney(String(i.price)),
  tiers: (i.tiers ?? []).map(t => ({
    min_qty: String(Number(t.min_qty)),
    price: maskMoney(String(t.price)),
    cost: t.cost ?? null,
    __k: ++key,
  })),
})

const draft = ref<PriceItem[]>([])
const selected = ref<number | null>(null)
/** Создание идёт той же карточкой: у новой услуги просто нет id. */
const fresh = ref<PriceItem | null>(null)

watch(items, (v) => {
  draft.value = (v ?? []).map(toDraft)
  if (!draft.value.some(i => i.id === selected.value)) selected.value = draft.value[0]?.id ?? null
}, { immediate: true })

/** Listbox сам ищет и группирует — своей раскладки списку не нужно. */
const navGroups = computed(() => {
  const byGroup = new Map<string, PriceItem[]>()
  for (const i of draft.value) {
    const g = i.group_name ?? 'Без группы'
    if (!byGroup.has(g)) byGroup.set(g, [])
    byGroup.get(g)!.push(i)
  }
  return [...byGroup].map(([label, options]) => ({ label, options }))
})

const current = computed(() => fresh.value ?? draft.value.find(i => i.id === selected.value) ?? null)
watch(selected, () => { fresh.value = null })

const error = ref('')
const busy = ref(false)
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

function startNew() {
  error.value = ''
  fresh.value = {
    id: 0, name: '', unit: 'шт', price: '', cost: null, active: true,
    group_id: current.value?.group_id ?? null, tiers: [],
  }
}

const save = () => act(async () => {
  const it = current.value
  if (!it) return
  if (fresh.value) {
    const { id } = await $fetch<{ id: number }>('/api/price', { method: 'POST', body: it })
    fresh.value = null
    selected.value = id
  } else {
    await $fetch<{ ok: boolean }>(`/api/price/${it.id}`, { method: 'PATCH', body: it })
  }
})

const addGroup = () => act(async () => {
  await $fetch<{ id: number }>('/api/price-groups', { method: 'POST', body: { name: freshGroup.value } })
  freshGroup.value = ''
  await refreshGroups()
})
</script>

<template>
  <div>
    <h1 class="text-2xl font-medium">Прайс</h1>
    <p class="mt-2 max-w-prose text-sm text-ink70">
      Слева услуги по группам, справа выбранная — целиком. У позиции есть розничная цена
      и, если нужно, сетка тиражей: «от такого количества — такая цена за единицу».
      Есть тиражи — в заказ подставится цена по тиражу, нет — розничная.
    </p>

    <Message v-if="error" severity="error" variant="simple" size="small" class="mt-4">
      {{ error }}
    </Message>

    <div class="mt-6 grid items-start gap-5 xl:grid-cols-[19rem_minmax(0,1fr)]">
      <Card class="p-card-plain">
        <template #content>
          <Button
            v-if="canEdit" label="Новая услуга" severity="secondary" outlined
            class="mb-3 w-full" @click="startNew"
          />

          <Listbox
            v-model="selected" :options="navGroups" option-group-label="label"
            option-group-children="options" option-label="name" option-value="id"
            filter filter-placeholder="Поиск по услуге" scroll-height="34rem"
            class="!border-0" empty-filter-message="Ничего не нашлось"
            empty-message="Прайс пуст. Добавьте первую услугу — она появится в выборе позиций заказа."
          >
            <template #option="{ option }">
              <span class="truncate" :class="{ 'text-ink45': !option.active }">{{ option.name }}</span>
            </template>
          </Listbox>

          <form v-if="canEdit" class="mt-3 border-t border-rule pt-4" @submit.prevent="addGroup">
            <label class="label" for="new-group">Новая группа</label>
            <div class="mt-1 flex gap-2">
              <InputText id="new-group" v-model="freshGroup" required placeholder="Баннеры" fluid />
              <Button type="submit" label="Создать" severity="secondary" outlined :loading="busy" />
            </div>
          </form>
        </template>
      </Card>

      <PriceItemCard
        v-if="current"
        :key="fresh ? 'new' : current.id"
        :item="current" :groups="groups ?? []"
        :can-edit="canEdit" :can-see-cost="canSeeCost"
        :busy="busy" :is-new="!!fresh"
        @save="save" @cancel="fresh = null"
      />
      <Card v-else class="p-card-plain">
        <template #content>
          <p class="py-12 text-center text-ink70">
            Прайс пуст. Добавьте первую услугу — она появится в выборе позиций заказа.
          </p>
        </template>
      </Card>
    </div>
  </div>
</template>
