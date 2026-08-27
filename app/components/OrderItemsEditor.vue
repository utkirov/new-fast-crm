<script setup lang="ts">
import type { PriceItem } from '~~/shared/types'
import type { ItemRow } from '~/utils/order'
import { money, num } from '~~/shared/format'

const rows = defineModel<ItemRow[]>({ required: true })
const props = defineProps<{ priceItems: PriceItem[], disabled?: boolean }>()

const byId = computed(() => new Map(props.priceItems.map(p => [p.id, p])))

const add = () => rows.value.push({ priceItemId: null, qty: '1', price: '' })
const remove = (i: number) => rows.value.splice(i, 1)

/** Цена прайса для выбранного количества — с учётом тиражей. */
const listPrice = (r: ItemRow) =>
  listPriceFor(byId.value.get(Number(r.priceItemId)), r.qty)

/** Цена подставляется как значение по умолчанию и остаётся редактируемой. */
function pick(i: number) {
  const r = rows.value[i]!
  const p = listPrice(r)
  if (p !== null) r.price = String(p)
}

const unit = (r: ItemRow) => byId.value.get(Number(r.priceItemId))?.unit ?? ''

/**
 * Количество меняет тираж, а тираж — цену. Пока менеджер не правил цену руками,
 * держим её равной прайсовой; тронул — больше не трогаем.
 */
function onQty(i: number, raw: string) {
  const r = rows.value[i]!
  const before = listPrice(r)
  r.qty = maskQty(raw)
  const after = listPrice(r)
  const untouched = before === null || Number(String(r.price).replace(/\s/g, '')) === before
  if (untouched && after !== null) r.price = String(after)
}

/** Отклонение от прайса не запрещаем — только показываем. */
const changed = (r: ItemRow) => {
  const p = listPrice(r)
  return p !== null && r.price !== '' && Number(String(r.price).replace(/\s/g, '')) !== p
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
          <td>
            <input
              class="input num" inputmode="decimal" :disabled="disabled"
              :value="r.qty" @input="onQty(i, ($event.target as HTMLInputElement).value)"
            >
          </td>
          <td class="text-ink45">{{ unit(r) || '—' }}</td>
          <td>
            <input
              class="input num" inputmode="numeric" :disabled="disabled"
              :value="r.price" @input="r.price = maskMoney(($event.target as HTMLInputElement).value)"
            >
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
