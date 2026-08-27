<script setup lang="ts">
import type { PriceItem } from '~~/shared/types'
import type { ItemRow } from '~/utils/order'
import { money, num } from '~~/shared/format'

const rows = defineModel<ItemRow[]>({ required: true })
const props = defineProps<{ priceItems: PriceItem[], disabled?: boolean }>()

const byId = computed(() => new Map(props.priceItems.map(p => [p.id, p])))

const add = () => rows.value.push(newItemRow())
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
    <DataTable :value="rows" data-key="__i">
      <template #empty>
        <span class="text-ink70">
          В заказе пока нет позиций. Добавьте первую — цена подставится из прайса,
          её можно поправить под тираж.
        </span>
      </template>

      <Column header="Позиция">
        <template #body="{ index }">
          <Select
            v-model="rows[index]!.priceItemId" :options="priceItems"
            option-label="name" option-value="id" placeholder="Выберите из прайса"
            :disabled="disabled" filter fluid @change="pick(index)"
          />
        </template>
      </Column>

      <Column header="Количество" style="width: 130px">
        <template #body="{ index }">
          <InputText
            class="num" inputmode="decimal" :disabled="disabled" fluid
            :model-value="rows[index]!.qty"
            @update:model-value="onQty(index, String($event ?? ''))"
          />
        </template>
      </Column>

      <Column header="Ед." style="width: 80px">
        <template #body="{ data: r }"><span class="text-ink45">{{ unit(r) || '—' }}</span></template>
      </Column>

      <Column header="Цена" style="width: 160px">
        <template #body="{ data: r, index }">
          <InputText
            class="num" inputmode="numeric" :disabled="disabled" fluid
            :model-value="r.price"
            @update:model-value="rows[index]!.price = maskMoney(String($event ?? ''))"
          />
          <Tag v-if="changed(r)" value="цена изменена" severity="warn" class="mt-1" />
        </template>
      </Column>

      <Column header="Сумма" style="width: 160px">
        <template #body="{ data: r }">
          <span class="num block">{{ num(rowSum(r.qty, r.price)) }}</span>
        </template>
      </Column>

      <Column style="width: 60px">
        <template #body="{ index }">
          <Button
            v-if="!disabled" label="✕" text rounded severity="danger" size="small"
            v-tooltip.top="'Убрать позицию'" @click="remove(index)"
          />
        </template>
      </Column>
    </DataTable>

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
