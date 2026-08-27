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
            <Select
              v-model="r.priceItemId" :options="priceItems" option-label="name" option-value="id"
              placeholder="Выберите из прайса" :disabled="disabled" filter fluid
              @change="pick(i)"
            />
          </td>
          <td>
            <InputText
              class="num" inputmode="decimal" :disabled="disabled" fluid
              :model-value="r.qty" @update:model-value="onQty(i, String($event ?? ''))"
            />
          </td>
          <td class="text-ink45">{{ unit(r) || '—' }}</td>
          <td>
            <InputText
              class="num" inputmode="numeric" :disabled="disabled" fluid
              :model-value="r.price" @update:model-value="r.price = maskMoney(String($event ?? ''))"
            />
            <div v-if="changed(r)" class="label mt-1 text-right" style="color: var(--color-m)">
              цена изменена
            </div>
          </td>
          <td class="num">{{ num(rowSum(r.qty, r.price)) }}</td>
          <td>
            <Button
              v-if="!disabled" label="✕" text rounded severity="danger" size="small"
              v-tooltip.top="'Убрать позицию'" @click="remove(i)"
            />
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
      <Button v-if="!disabled" label="Добавить позицию" severity="secondary" outlined @click="add" />
      <div v-else />
      <div class="text-sm">
        <span class="label">Сумма позиций</span>
        <span class="num ml-3 text-base">{{ money(itemsSubtotal(rows)) }}</span>
      </div>
    </div>
  </div>
</template>
