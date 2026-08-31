<script setup lang="ts">
import type { PriceItem, PriceGroup } from '~~/shared/types'
import type { ItemRow } from '~/utils/order'
import { money, num } from '~~/shared/format'

const { t } = useI18n()
const rows = defineModel<ItemRow[]>({ required: true })
const props = defineProps<{ priceItems: PriceItem[], disabled?: boolean }>()
const emit = defineEmits<{ priceAdded: [id: number] }>()

/**
 * Услуги нет в прайсе — заводим не выходя из заказа.
 *
 * Прайс правит только директор: цена услуги — это деньги компании, и решение
 * о ней не принимается на бегу при наборе заказа. Менеджеру видна подсказка,
 * а не кнопка, которая ответит 403.
 */
const { user } = useUserSession()
const canAddToPrice = computed(() => user.value?.role === 'director')

const { data: groups } = await useFetch<PriceGroup[]>('/api/price-groups')
const groupOptions = computed(() => [
  { id: null as number | null, name: t('price.noGroup') },
  ...(groups.value ?? []),
])

const freshOpen = ref(false)
const freshBusy = ref(false)
const freshError = ref('')
const fresh = reactive({ name: '', unit: 'шт', price: '', group_id: null as number | null })

async function createPriceItem() {
  freshError.value = ''
  freshBusy.value = true
  try {
    const { id } = await $fetch<{ id: number }>('/api/price', { method: 'POST', body: { ...fresh } })
    emit('priceAdded', id)
    // Строку заводим сразу: услугу добавляли ради этого заказа, а не впрок.
    rows.value.push({ ...newItemRow(), priceItemId: id, price: fresh.price })
    freshOpen.value = false
    Object.assign(fresh, { name: '', unit: 'шт', price: '', group_id: null })
  } catch (e) {
    freshError.value = apiError(e)
  } finally {
    freshBusy.value = false
  }
}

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

/**
 * Выбор услуги — модальным окном с фото вместо плоского списка из полусотни
 * названий. Один экземпляр диалога на весь редактор, строку помнит pickerRow.
 */
const pickerOpen = ref(false)
const pickerRow = ref<number | null>(null)
function openPicker(i: number) { pickerRow.value = i; pickerOpen.value = true }
function onPicked(item: PriceItem) {
  const i = pickerRow.value
  if (i === null) return
  rows.value[i]!.priceItemId = item.id
  pick(i)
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
          {{ t('order.editorEmpty') }}
        </span>
      </template>

      <Column :header="t('order.itemColumn')">
        <template #body="{ index }">
          <button
            type="button" :disabled="disabled"
            class="flex w-full items-center justify-between gap-2 rounded-lg border border-rule px-3 py-2 text-left text-sm transition-colors enabled:hover:border-ink45 disabled:opacity-70"
            @click="openPicker(index)"
          >
            <span class="min-w-0 truncate" :class="{ 'text-ink45': !rows[index]!.priceItemId }">
              {{ byId.get(Number(rows[index]!.priceItemId))?.name ?? t('order.pickFromPrice') }}
            </span>
            <Icon v-if="!disabled" name="ph:caret-right" size="14" class="shrink-0 text-ink45" />
          </button>
        </template>
      </Column>

      <Column :header="t('order.qtyColumn')" style="width: 130px">
        <template #body="{ index }">
          <InputText
            class="num" inputmode="decimal" :disabled="disabled" fluid
            :model-value="rows[index]!.qty"
            @update:model-value="onQty(index, String($event ?? ''))"
          />
        </template>
      </Column>

      <Column :header="t('order.unitColumn')" style="width: 80px">
        <template #body="{ data: r }"><span class="text-ink45">{{ unit(r) || t('common.notSet') }}</span></template>
      </Column>

      <Column :header="t('order.priceColumn')" style="width: 160px">
        <template #body="{ data: r, index }">
          <InputText
            class="num" inputmode="numeric" :disabled="disabled" fluid
            :model-value="r.price"
            @update:model-value="rows[index]!.price = maskMoney(String($event ?? ''))"
          />
          <Tag v-if="changed(r)" :value="t('order.priceChangedTag')" severity="warn" class="mt-1" />
        </template>
      </Column>

      <Column :header="t('finance.amount')" style="width: 160px">
        <template #body="{ data: r }">
          <span class="num block">{{ num(rowSum(r.qty, r.price)) }}</span>
        </template>
      </Column>

      <Column style="width: 60px">
        <template #body="{ index }">
          <Button
            v-if="!disabled" label="✕" :aria-label="t('order.removeItem')" text rounded severity="danger" size="small"
            v-tooltip.top="t('order.removeItem')" @click="remove(index)"
          />
        </template>
      </Column>
    </DataTable>

    <div class="mt-4 flex flex-wrap items-center justify-between gap-3">
      <div v-if="!disabled" class="flex flex-wrap items-center gap-2">
        <Button :label="t('order.addItem')" severity="secondary" outlined @click="add" />
        <Button
          v-if="canAddToPrice" :label="t('order.newPriceItem')" severity="secondary" text
          v-tooltip.top="t('order.newPriceItemTooltip')"
          @click="freshOpen = true"
        />
        <span v-else class="text-xs text-ink45">{{ t('order.noPriceItemHint') }}</span>
      </div>
      <div v-else />
      <div class="text-sm">
        <span class="label">{{ t('order.subtotal') }}</span>
        <span class="num ml-3 text-base">{{ money(itemsSubtotal(rows)) }}</span>
      </div>
    </div>

    <Dialog v-model:visible="freshOpen" modal :header="t('order.newPriceItem')" style="width: 30rem">
      <p class="mb-5 text-sm text-ink70">
        {{ t('order.newPriceItemBody') }}
      </p>
      <div class="grid grid-cols-2 gap-4">
        <label class="col-span-2 block">
          <span class="label">{{ t('order.itemNameLabel') }}</span>
          <InputText v-model="fresh.name" :placeholder="t('price.namePlaceholder')" fluid class="mt-1" />
        </label>
        <label class="block">
          <span class="label">{{ t('price.groupLabel') }}</span>
          <Select
            v-model="fresh.group_id" :options="groupOptions" option-label="name"
            option-value="id" fluid class="mt-1"
          />
        </label>
        <label class="block">
          <span class="label">{{ t('price.unitLabel') }}</span>
          <InputText v-model="fresh.unit" :placeholder="t('price.unitPlaceholder')" fluid class="mt-1" />
        </label>
        <label class="col-span-2 block">
          <span class="label">{{ t('order.unitPriceLabel') }}</span>
          <InputText
            class="num mt-1" inputmode="numeric" fluid
            :model-value="fresh.price"
            @update:model-value="fresh.price = maskMoney(String($event ?? ''))"
          />
        </label>
      </div>
      <Transition name="form-error">
        <div v-if="freshError" class="mt-4">
          <Message severity="error" variant="simple" size="small">{{ freshError }}</Message>
        </div>
      </Transition>
      <template #footer>
        <Button :label="t('common.cancel')" severity="secondary" outlined @click="freshOpen = false" />
        <Button
          :label="t('order.createAndAdd')" :loading="freshBusy"
          :disabled="!fresh.name.trim() || !fresh.price"
          @click="createPriceItem"
        />
      </template>
    </Dialog>

    <OrderServicePicker v-model:visible="pickerOpen" :items="priceItems" @select="onPicked" />
  </div>
</template>
