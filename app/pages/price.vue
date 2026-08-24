<script setup lang="ts">
import type { PriceItem } from '~~/shared/types'
import { money } from '~~/shared/format'

definePageMeta({ title: 'Прайс' })

const { user } = useUserSession()
const canEdit = computed(() => user.value?.role === 'director')

// Директор видит и архивные позиции: их цены всё ещё стоят в старых заказах.
const { data: items, refresh } = await useFetch<PriceItem[]>('/api/price', {
  query: { all: computed(() => (canEdit.value ? '1' : '')) },
})

const draft = ref<PriceItem[]>([])
watch(items, v => { draft.value = (v ?? []).map(i => ({ ...i })) }, { immediate: true })

const dirty = computed(() =>
  draft.value.filter((d, i) => {
    const o = items.value?.[i]
    return o && (d.name !== o.name || d.unit !== o.unit
      || Number(d.price) !== Number(o.price) || d.active !== o.active)
  }),
)

const fresh = reactive({ name: '', unit: 'шт', price: '' })
const error = ref('')
const busy = ref(false)

async function save() {
  error.value = ''
  busy.value = true
  try {
    for (const d of dirty.value) {
      await $fetch<{ ok: boolean }>(`/api/price/${d.id}`, { method: 'PATCH', body: d })
    }
    await refresh()
  } catch (e) {
    error.value = apiError(e)
  } finally {
    busy.value = false
  }
}

async function add() {
  error.value = ''
  busy.value = true
  try {
    await $fetch<{ id: number }>('/api/price', { method: 'POST', body: { ...fresh } })
    Object.assign(fresh, { name: '', unit: 'шт', price: '' })
    await refresh()
  } catch (e) {
    error.value = apiError(e)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="max-w-5xl">
    <div class="mb-6">
      <div class="label mb-1">Справочник</div>
      <h1 class="text-2xl font-medium">Прайс</h1>
      <p class="mt-2 max-w-prose text-sm text-ink70">
        Одна цена за единицу. В заказе она подставляется как значение по умолчанию
        и остаётся редактируемой, а правка прайса не меняет уже созданные заказы.
      </p>
    </div>

    <table class="tbl">
      <thead>
        <tr>
          <th>Наименование</th>
          <th style="width: 90px">Ед.</th>
          <th class="num" style="width: 170px">Цена</th>
          <th v-if="canEdit" style="width: 120px">В работе</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in draft" :key="row.id">
          <template v-if="canEdit">
            <td><input v-model="row.name" class="input"></td>
            <td><input v-model="row.unit" class="input"></td>
            <td><input v-model="row.price" class="input num" inputmode="numeric"></td>
            <td>
              <label class="flex items-center gap-2 text-sm">
                <input v-model="row.active" type="checkbox">
                {{ row.active ? 'да' : 'архив' }}
              </label>
            </td>
          </template>
          <template v-else>
            <td>{{ row.name }}</td>
            <td class="text-ink70">{{ row.unit }}</td>
            <td class="num">{{ money(row.price) }}</td>
          </template>
        </tr>
        <tr v-if="!draft.length">
          <td :colspan="canEdit ? 4 : 3" class="text-ink70">
            Прайс пуст. Добавьте первую услугу — она появится в выборе позиций заказа.
          </td>
        </tr>
      </tbody>
    </table>

    <p v-if="error" class="mt-4 text-sm text-flag">{{ error }}</p>

    <div v-if="canEdit" class="mt-4 flex items-center gap-3">
      <button class="btn" :disabled="busy || !dirty.length" @click="save">
        {{ busy ? 'Сохраняем…' : `Сохранить (${dirty.length})` }}
      </button>
      <span v-if="!dirty.length" class="text-sm text-ink45">Изменений нет</span>
    </div>

    <form v-if="canEdit" class="sheet mt-8 border border-rule p-5" @submit.prevent="add">
      <div class="label mb-3">Новая позиция</div>
      <div class="flex items-end gap-3">
        <label class="flex-1">
          <span class="label">Наименование</span>
          <input v-model="fresh.name" class="input mt-1" required>
        </label>
        <label style="width: 90px">
          <span class="label">Ед.</span>
          <input v-model="fresh.unit" class="input mt-1" required>
        </label>
        <label style="width: 170px">
          <span class="label">Цена</span>
          <input v-model="fresh.price" class="input num mt-1" inputmode="numeric" required>
        </label>
        <button type="submit" class="btn" :disabled="busy">Добавить</button>
      </div>
    </form>
  </div>
</template>
