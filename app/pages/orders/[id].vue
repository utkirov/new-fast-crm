<script setup lang="ts">
import type { Order, OrderStatus, PriceItem } from '~~/shared/types'
import type { ItemRow } from '~/utils/order'
import { money, date, percent, toIsoDate, fromIsoDate } from '~~/shared/format'

definePageMeta({ title: 'Заказ' })

const route = useRoute()
const { user } = useUserSession()
const canEdit = computed(() => user.value?.role === 'director' || user.value?.role === 'manager')
const canStepBack = computed(() => user.value?.role === 'director')
const canSeeFinance = computed(() => user.value?.role === 'director' || user.value?.role === 'finance')

const tab = ref<'items' | 'finance'>('items')
const tabs = computed(() => [
  { key: 'items' as const, label: 'Состав' },
  ...(canSeeFinance.value ? [{ key: 'finance' as const, label: 'Финансы' }] : []),
])

const { data: order, refresh } = await useFetch<Order>(`/api/orders/${route.params.id}`)
const { data: statuses } = await useFetch<OrderStatus[]>('/api/statuses')
const { data: priceItems, refresh: refreshPrice } = await useFetch<PriceItem[]>('/api/price')

const error = ref('')
const busy = ref(false)

/**
 * Правка — отдельный режим, а не всегдашнее состояние полей.
 *
 * Заказ открывают десять раз в день, чтобы посмотреть и отметить сделанное.
 * Когда цена и количество всё это время стоят полями ввода, рано или поздно
 * кто-то поправит сумму договора, целясь мимо. Кнопка «Редактировать» стоит
 * ровно один щелчок и убирает целый класс случайностей.
 */
const editing = ref(false)

/** Соседние статусы берём из справочника: шаг задан таблицей, а не арифметикой. */
const at = computed(() => (statuses.value ?? []).findIndex(s => s.code === order.value?.status))
const next = computed(() => statuses.value?.[at.value + 1] ?? null)
const prev = computed(() => statuses.value?.[at.value - 1] ?? null)

const details = reactive({ deadline: null as Date | null, comment: '' })
const rows = ref<ItemRow[]>([])

function resetDraft() {
  const o = order.value
  if (!o) return
  details.deadline = fromIsoDate(o.deadline)
  details.comment = o.comment ?? ''
  rows.value = (o.items ?? []).map((i, n) => ({
    priceItemId: i.price_item_id,
    qty: String(Number(i.qty)),
    price: String(i.price),
    __i: n,
  }))
}
watch(order, resetDraft, { immediate: true })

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

const setStatus = (status: number) =>
  act(() => $fetch<{ ok: boolean }>(`/api/orders/${route.params.id}/status`, { method: 'PATCH', body: { status } }))

/** Сохраняем обе части одной кнопкой — режим правки у них общий. */
const saveAll = () => act(async () => {
  if (itemsDirty.value) {
    await $fetch<{ ok: boolean }>(`/api/orders/${route.params.id}/items`, {
      method: 'PUT', body: { items: toItemsPayload(rows.value) },
    })
  }
  if (detailsDirty.value) {
    await $fetch<{ ok: boolean }>(`/api/orders/${route.params.id}`, {
      method: 'PATCH',
      body: { comment: details.comment, deadline: toIsoDate(details.deadline) },
    })
  }
  editing.value = false
})

function cancelEdit() {
  if (dirty.value && !confirm('Отменить правку? Несохранённые изменения пропадут.')) return
  resetDraft()
  editing.value = false
  error.value = ''
}

/**
 * Повтор заказа. Состав копирует сервер — здесь спрашиваем только срок:
 * он у повтора всегда новый, а остальное берётся из исходного заказа.
 */
const repeatOpen = ref(false)
const repeatDeadline = ref<Date | null>(null)
const repeatError = ref('')

async function repeat() {
  repeatError.value = ''
  busy.value = true
  try {
    const { id } = await $fetch<{ id: number, number: string }>(
      `/api/orders/${route.params.id}/repeat`,
      { method: 'POST', body: { deadline: toIsoDate(repeatDeadline.value) } },
    )
    repeatOpen.value = false
    await navigateTo(`/orders/${id}`)
  } catch (e) {
    repeatError.value = apiError(e)
  } finally {
    busy.value = false
  }
}

/**
 * Несохранённое. Уйти со страницы, не нажав «Сохранить», слишком легко —
 * раньше правки просто пропадали.
 */
const itemsDirty = computed(() => {
  // Сравниваем числами, а не строками: маска сумм ставит пробелы разрядов,
  // и «12 000» против «12000» показывало бы правку там, где её нет.
  const key = (item: unknown, qty: unknown, price: unknown) =>
    `${item}:${Number(qty)}:${Number(String(price ?? '').replace(/\s/g, ''))}`

  const saved = (order.value?.items ?? [])
    .map(i => key(i.price_item_id, i.qty, i.price)).join('|')
  const now = rows.value
    .filter(r => r.priceItemId)
    .map(r => key(r.priceItemId, r.qty, r.price)).join('|')
  return saved !== now
})

const detailsDirty = computed(() =>
  !!order.value
  && (toIsoDate(details.deadline) !== String(order.value.deadline).slice(0, 10)
    || details.comment !== (order.value.comment ?? '')))

const dirty = computed(() => itemsDirty.value || detailsDirty.value)

onBeforeRouteLeave(() => dirty.value
  ? confirm('В заказе есть несохранённые изменения. Уйти и потерять их?')
  : true)

/** Итоги справа: подписи, значения и то, какие строки выделены. */
const totals = computed(() => {
  const o = order.value
  if (!o) return []
  return [
    { k: 'Сумма позиций', v: money(o.subtotal), strong: false, flag: false, rule: false },
    { k: `Скидка ${percent(o.discount_percent)}`, v: `−${money(Number(o.subtotal) - Number(o.total))}`, strong: false, flag: false, rule: false },
    { k: 'Сумма договора', v: money(o.total), strong: true, flag: false, rule: true },
    { k: 'Поступило', v: money(o.paid), strong: false, flag: false, rule: false },
    { k: 'Остаток к оплате', v: money(o.due), strong: true, flag: Number(o.due) > 0, rule: true },
  ]
})
</script>

<template>
  <div v-if="order">
    <div class="label mb-1">
      <NuxtLink to="/orders" class="hover:text-ink">Заказы</NuxtLink>
    </div>

    <!-- Полоса действий: всё, что делают с заказом, собрано в один ряд,
         чтобы до кнопки этапа не приходилось прокручивать страницу. -->
    <div class="p-card-plain mb-4 flex flex-wrap items-center gap-x-7 gap-y-4 px-5 py-4 sm:px-6">
      <div>
        <div class="label">Заказ</div>
        <div class="num !text-left mt-1 text-2xl font-medium">{{ order.number }}</div>
      </div>

      <div class="hidden h-11 w-px bg-rule sm:block" />

      <!-- Шкала из четырёх клеток шире телефона: пусть едет она, а не карточка.
           Без этого «Выдан» уходил за край и был недостижим. -->
      <div class="min-w-0 max-w-full">
        <div class="label mb-1.5">Этап</div>
        <div class="flex items-center gap-3 overflow-x-auto pb-1">
          <OrderStage :milestone="order.milestone" :name="order.status_name" large />
        </div>
      </div>

      <div v-if="canEdit" class="flex gap-2">
        <Button
          v-if="prev && canStepBack" severity="secondary" outlined :disabled="busy"
          :label="`← ${prev.name}`" @click="setStatus(prev.code)"
        />
        <Button v-if="next" :loading="busy" :label="`${next.name} →`" @click="setStatus(next.code)" />
      </div>

      <div v-if="order.overdue" class="px-3 py-1.5 text-sm" style="color: var(--color-flag); box-shadow: inset 0 0 0 1px var(--color-flag); border-radius: 8px">
        Просрочен
      </div>

      <div class="flex flex-wrap gap-2 sm:ml-auto">
        <template v-if="canEdit">
          <Button
            v-if="!editing" label="Редактировать" severity="secondary" outlined
            v-tooltip.top="'Открыть состав и сведения для правки'"
            @click="editing = true"
          />
          <template v-else>
            <Button :loading="busy" :disabled="!dirty" label="Сохранить" @click="saveAll" />
            <Button label="Отмена" severity="secondary" text :disabled="busy" @click="cancelEdit" />
          </template>
        </template>
        <Button
          v-if="canEdit && !editing" label="Повторить" severity="secondary" outlined
          v-tooltip.top="'Создать такой же заказ на этого клиента'"
          @click="repeatOpen = true"
        />
        <!-- Просмотр отдельной кнопкой: чек уходит клиенту в мессенджер,
             и перед отправкой его хочется увидеть, а не найти в «Загрузках». -->
        <Button
          as="a" :href="`/api/orders/${order.id}/receipt.pdf?view=1`" target="_blank"
          label="Чек" severity="secondary" outlined
        />
        <Button
          as="a" :href="`/api/orders/${order.id}/receipt.pdf`"
          label="Скачать" severity="secondary" outlined
        />
      </div>
    </div>

    <Dialog v-model:visible="repeatOpen" modal header="Повторить заказ" style="width: 26rem">
      <p class="mb-5 text-sm text-ink70">
        Создадим новый заказ на того же клиента с тем же составом. Цены
        подставятся текущие из прайса, скидка — по сегодняшнему уровню клиента.
      </p>
      <label class="block">
        <span class="label">Срок готовности нового заказа</span>
        <DatePicker v-model="repeatDeadline" date-format="dd.mm.yy" show-icon fluid class="mt-1" />
      </label>
      <Message v-if="repeatError" severity="error" variant="simple" size="small" class="mt-4">
        {{ repeatError }}
      </Message>
      <template #footer>
        <Button label="Отмена" severity="secondary" outlined @click="repeatOpen = false" />
        <Button
          :loading="busy" :disabled="!repeatDeadline"
          label="Создать повтор" @click="repeat"
        />
      </template>
    </Dialog>

    <div class="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div class="p-card-plain overflow-hidden">
        <div class="flex border-b border-rule">
          <button
            v-for="t in tabs"
            :key="t.key"
            class="label px-5 py-4 transition-colors sm:px-6"
            :class="tab === t.key ? '!text-ink' : 'hover:text-ink'"
            :style="tab === t.key ? { boxShadow: 'inset 0 -2px 0 var(--color-ink)' } : undefined"
            @click="tab = t.key"
          >{{ t.label }}</button>
        </div>

        <div class="p-5 sm:p-6">
          <template v-if="tab === 'items'">
            <template v-if="editing">
              <OrderItemsEditor
                v-model="rows" :price-items="priceItems ?? []"
                :disabled="!canEdit" @price-added="() => refreshPrice()"
              />
              <p v-if="itemsDirty" class="mt-4 text-xs" style="color: var(--color-flag)">
                Состав изменён и ещё не сохранён — нажмите «Сохранить» наверху.
              </p>
            </template>
            <OrderChecklist
              v-else
              :order-id="order.id" :items="order.items ?? []" :can-tick="canEdit"
              @changed="refresh"
            />
          </template>
          <OrderFinance v-else :order-id="order.id" @changed="refresh" />
        </div>
      </div>

      <div class="flex flex-col gap-4">
        <div class="p-card-plain p-5">
          <div class="label mb-3.5">Сведения</div>
          <div class="flex flex-col gap-3 text-sm">
            <div class="flex items-baseline gap-3">
              <span class="w-28 flex-none text-ink45">Клиент</span>
              <ClientContact :order="order" />
            </div>
            <div class="flex items-baseline gap-3">
              <span class="w-28 flex-none text-ink45">Менеджер</span>
              <span>{{ order.manager_name || '—' }}</span>
            </div>
            <div class="flex items-baseline gap-3">
              <span class="w-28 flex-none text-ink45">Создан</span>
              <span class="num !text-left">{{ date(order.created_at) }}</span>
            </div>
            <label class="flex items-baseline gap-3">
              <span class="w-28 flex-none text-ink45">Срок</span>
              <DatePicker
                v-if="editing" v-model="details.deadline" date-format="dd.mm.yy" fluid size="small"
              />
              <span v-else class="num !text-left" :style="order.overdue ? { color: 'var(--color-flag)' } : undefined">
                {{ date(order.deadline) }}
              </span>
            </label>
            <label class="flex items-baseline gap-3">
              <span class="w-28 flex-none text-ink45">Комментарий</span>
              <InputText v-if="editing" v-model="details.comment" placeholder="—" fluid size="small" />
              <span v-else :class="order.comment ? '' : 'text-ink45'">{{ order.comment || '—' }}</span>
            </label>
          </div>
          <p v-if="editing && detailsDirty" class="mt-3 text-xs" style="color: var(--color-flag)">
            Не сохранено.
          </p>
        </div>

        <div class="p-card-plain overflow-hidden">
          <div class="label px-5 pb-2 pt-4">Деньги по заказу</div>
          <div
            v-for="(t, i) in totals"
            :key="i"
            class="flex items-baseline gap-3 px-5 py-2.5"
            :class="t.rule ? 'border-t border-rule' : ''"
          >
            <span class="text-sm" :class="t.strong ? 'font-medium' : 'text-ink45'">{{ t.k }}</span>
            <span
              class="num ml-auto text-sm"
              :class="t.strong ? 'font-medium' : ''"
              :style="t.flag ? { color: 'var(--color-flag)' } : undefined"
            >{{ t.v }}</span>
          </div>
          <div class="p-4 pt-3">
            <Button
              v-if="canSeeFinance" fluid label="Внести оплату" @click="tab = 'finance'"
            />
          </div>
        </div>
      </div>
    </div>

    <Message v-if="error" severity="error" variant="simple" size="small" class="mt-4">{{ error }}</Message>
  </div>
</template>
