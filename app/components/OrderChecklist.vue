<script setup lang="ts">
import type { OrderItem } from '~~/shared/types'
import { money, num } from '~~/shared/format'

/**
 * Состав заказа в работе: что печатаем, сколько это стоит и что уже сделано.
 *
 * Это не форма правки — цены и количества здесь только показаны. Заказ
 * открывают десять раз в день, чтобы отметить сделанное, и поля ввода на
 * каждой цифре означали бы, что рано или поздно кто-то поправит сумму
 * договора, целясь в галку.
 *
 * Галка и заметка живут на строке состава: «в работе» ничего не говорит
 * о том, сколько позиций из семи уже готово.
 */
const { t } = useI18n()
const props = defineProps<{
  orderId: number
  items: OrderItem[]
  /** Отмечать готовность может тот же, кто двигает статус. */
  canTick: boolean
}>()
const emit = defineEmits<{ changed: [] }>()

const busy = ref(0)
const error = ref('')

const done = computed(() => props.items.filter(i => i.done).length)
const ratio = computed(() => (props.items.length ? done.value / props.items.length : 0))

async function patch(itemId: number, body: Record<string, unknown>) {
  error.value = ''
  busy.value++
  try {
    await $fetch<{ ok: boolean }>(`/api/orders/${props.orderId}/checklist`, {
      method: 'PATCH', body: { itemId, ...body },
    })
    emit('changed')
  } catch (e) {
    error.value = apiError(e)
  } finally {
    busy.value--
  }
}

const tick = (item: OrderItem, value: boolean) => patch(item.id, { done: value })
/** Заметку шлём по уходу из поля, а не на каждую букву: запрос на нажатие
    клавиши очередью лёг бы на единственное соединение PGlite. */
const saveNote = (item: OrderItem, value: string) => {
  if ((value || '') === (item.note ?? '')) return
  return patch(item.id, { note: value })
}
</script>

<template>
  <div>
    <div v-if="items.length" class="mb-4">
      <div class="mb-1.5 flex items-baseline justify-between">
        <span class="label">{{ t('order.readiness') }}</span>
        <span class="num text-sm">{{ t('order.doneOfTotal', { done, total: items.length }) }}</span>
      </div>
      <ProgressBar :value="Math.round(ratio * 100)" :show-value="false" style="height: 6px" />
    </div>

    <DataTable :value="items" data-key="id">
      <template #empty>
        <span class="text-ink70">
          {{ t('order.itemsEmpty') }}
        </span>
      </template>

      <Column v-if="canTick" style="width: 52px">
        <template #header>
          <span class="sr-only">{{ t('order.doneHeader') }}</span>
        </template>
        <template #body="{ data }">
          <!-- Мобиле-фёрст: сама галка кита — около 20px, палец на телефоне
               целится хуже мыши. label вокруг растягивает область нажатия
               до полноценных 44px, ничего не меняя в поведении компонента —
               клик по любому месту метки доходит до вложенного input. -->
          <label class="grid h-11 w-11 -m-2 cursor-pointer place-items-center">
            <Checkbox
              :model-value="data.done" binary :disabled="busy > 0"
              :aria-label="t('order.doneAria', { name: data.name_snapshot })"
              @update:model-value="tick(data, $event)"
            />
          </label>
        </template>
      </Column>

      <Column :header="t('order.serviceColumn')">
        <template #body="{ data }">
          <div class="flex flex-wrap items-center gap-2">
            <span
              class="checklist-name"
              :class="data.done ? 'text-ink45 line-through' : ''"
            >{{ data.name_snapshot }}</span>
            <Tag v-if="data.price_changed" :value="t('order.priceChangedTag')" severity="warn" />
          </div>
        </template>
      </Column>

      <Column :header="t('summary.qty')" style="width: 110px">
        <template #body="{ data }">
          <span class="num block">{{ num(Number(data.qty)) }} {{ data.unit }}</span>
        </template>
      </Column>

      <!-- Цена и сумма скрыты на телефоне, а не просто едут вбок вместе со
           всей таблицей: цех отмечает готовое с того, что в кармане, и там
           это не то, ради чего открыли вкладку — галка, имя и заметка важнее. -->
      <Column :header="t('order.priceColumn')" header-class="hidden sm:table-cell" body-class="hidden sm:table-cell" style="width: 150px">
        <template #body="{ data }"><span class="num block">{{ money(data.price) }}</span></template>
      </Column>

      <Column :header="t('finance.amount')" header-class="hidden sm:table-cell" body-class="hidden sm:table-cell" style="width: 160px">
        <template #body="{ data }">
          <span class="num block font-medium">{{ money(data.sum) }}</span>
        </template>
      </Column>

      <Column :header="t('common.note')" style="width: 230px">
        <template #body="{ data }">
          <InputText
            v-if="canTick" :default-value="data.note ?? ''" fluid size="small"
            :placeholder="t('order.notePlaceholder')"
            :aria-label="t('order.noteAria', { name: data.name_snapshot })"
            @change="saveNote(data, ($event.target as HTMLInputElement).value)"
          />
          <span v-else class="text-sm text-ink70">{{ data.note || t('common.notSet') }}</span>
        </template>
      </Column>
    </DataTable>

    <Transition name="form-error">
      <div v-if="error" class="mt-3">
        <Message severity="error" variant="simple" size="small">{{ error }}</Message>
      </div>
    </Transition>
  </div>
</template>
