<script setup lang="ts">
import type { PriceItem } from '~~/shared/types'
import type { ItemRow } from '~/utils/order'
import { money, num } from '~~/shared/format'

const rows = defineModel<ItemRow[]>({ required: true })
const props = defineProps<{ priceItems: PriceItem[], disabled?: boolean }>()

const byId = computed(() => new Map(props.priceItems.map(p => [p.id, p])))

const add = () => rows.value.push({ priceItemId: null, qty: '1', price: '' })
const remove = (i: number) => rows.value.splice(i, 1)

/** Цена прайса подставляется как значение по умолчанию и остаётся редактируемой. */
function pick(i: number) {
  const p = byId.value.get(Number(rows.value[i]!.priceItemId))
  if (p) rows.value[i]!.price = String(p.price)
}

const unit = (r: ItemRow) => byId.value.get(Number(r.priceItemId))?.unit ?? ''

/** Отклонение от прайса не запрещаем — только показываем. */
const changed = (r: ItemRow) => {
  const p = byId.value.get(Number(r.priceItemId))
  return !!p && r.price !== '' && Number(r.price) !== Number(p.price)
}
</script>

<template>
  <div>
    <table class="tbl">
      <thead>
        <tr>
          <th style="width: 45%">Позиция</th>
          <th class="num" style="width: 110px">Количество</th>
          <th style="width: 60px">Ед.</th>
          <th class="num" style="width: 140px">Цена</th>
          <th class="num" style="width: 150px">Сумма</th>
          <th style="width: 40px" />
        </tr>
      </thead>
      <tbody>
        <tr v-for="(r, i) in rows" :key="i">
          <td>
            <select v-model.number="r.priceItemId" class="input" :disabled="disabled" @change="pick(i)">
              <option :value="null" disabled>Выберите из прайса</option>
              <option v-for="p in priceItems" :key="p.id" :value="p.id">{{ p.name }}</option>
            </select>
          </td>
          <td><input v-model="r.qty" class="input num" inputmode="decimal" :disabled="disabled"></td>
          <td class="text-ink45">{{ unit(r) || '—' }}</td>
          <td>
            <input v-model="r.price" class="input num" inputmode="numeric" :disabled="disabled">
            <div v-if="changed(r)" class="label mt-1 text-right" style="color: var(--color-m)">
              цена изменена
            </div>
          </td>
          <td class="num">{{ num(rowSum(r.qty, r.price)) }}</td>
          <td>
            <button
              v-if="!disabled" type="button" class="text-ink45 hover:text-flag"
              title="Убрать позицию" @click="remove(i)"
            >✕</button>
          </td>
        </tr>
        <tr v-if="!rows.length">
          <td colspan="6" class="text-ink70">
            В заказе пока нет позиций. Добавьте первую — цена подставится из прайса,
            её можно поправить под тираж.
          </td>
        </tr>
      </tbody>
    </table>

    <div class="mt-4 flex items-center justify-between">
      <button v-if="!disabled" type="button" class="btn-ghost" @click="add">Добавить позицию</button>
      <div v-else />
      <div class="text-sm">
        <span class="label">Сумма позиций</span>
        <span class="num ml-3 text-base">{{ money(itemsSubtotal(rows)) }}</span>
      </div>
    </div>
  </div>
</template>
