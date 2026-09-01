<script setup lang="ts">
import type { PriceItem, PriceGroup } from '~~/shared/types'
import { money } from '~~/shared/format'

/**
 * Одна услуга целиком: розница, закупка, наценка, фото, цвета и сетка тиражей.
 *
 * Прайс правят раз в месяц, а смотрят каждый день, поэтому на экране одна
 * карточка, а не 52 формы разом: так видно всё об услуге и нечего перепутать
 * с соседней строкой.
 *
 * Черновик правится на месте — карточка меняет поля переданного объекта,
 * а сохраняет его страница: она же знает, создание это или правка.
 */
const props = defineProps<{
  item: PriceItem
  groups: PriceGroup[]
  canEdit: boolean
  /** Закупку и наценку видят только директор и финансист. */
  canSeeCost: boolean
  busy: boolean
  isNew: boolean
}>()
defineEmits<{ save: [], cancel: [] }>()

const { t } = useI18n()

const groupOptions = computed(() => [
  { id: null as number | null, name: t('price.noGroup') },
  ...props.groups,
])

const times = (k: number | null) => (k ? '×' + k.toFixed(2).replace('.', ',') : '—')
const markupOf = (price: unknown, cost: unknown) => {
  const c = unmask(cost)
  return c ? unmask(price) / c : null
}

const itemMarkup = computed(() => markupOf(props.item.price, props.item.cost))

/**
 * Аутсорс и закупка — два разных факта. Печатает подрядчик или наш цех —
 * решает эта галка, и только она отвечает за автоматический расход по
 * аутсорсу (POST /api/orders/:id/outsource). Закупка — просто число,
 * доступное в обоих случаях: у своих позиций тоже есть себестоимость
 * (бумага, краска), просто она не идёт в тот расчёт.
 */
const outsourceOptions = computed(() => [
  { label: t('price.printOurselves'), value: false },
  { label: t('price.outsourceOption'), value: true },
])

const tiers = computed(() => props.item.tiers ?? [])

/**
 * Цена, растущая с тиражом, — почти всегда опечатка. Не запрещаем,
 * показываем: запретить значит спорить с тем, что ввёл директор.
 */
const risesAt = (i: number) =>
  i > 0 && unmask(tiers.value[i]!.price) > unmask(tiers.value[i - 1]!.price)

let key = 0
const addTier = () => props.item.tiers!.push({ min_qty: '', price: '', cost: null, __k: --key })
const dropTier = (i: number) => props.item.tiers!.splice(i, 1)

/**
 * Наценка на всю сетку разом. Закупку не трогаем — пересчитывается только
 * то, что мы берём с клиента. Ступени без закупки пропускаются: печатаем
 * сами, наценке не от чего считаться.
 */
function applyMarkup(k = 1.5) {
  const it = props.item
  if (it.cost) it.price = maskMoney(String(Math.round(unmask(it.cost) * k)))
  for (const t of it.tiers ?? []) {
    if (t.cost) t.price = maskMoney(String(Math.round(unmask(t.cost) * k)))
  }
}

/** Фото: сжимается в браузере до превью — на диск и в бакет ничего не идёт. */
const fileInput = ref<HTMLInputElement | null>(null)
const imageError = ref('')

async function onImageChange(e: Event) {
  imageError.value = ''
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  try {
    props.item.image = await resizeImage(file)
  } catch {
    imageError.value = t('price.imageError')
  }
}
</script>

<template>
  <Card class="p-card-plain">
    <template #content>
      <!-- Реструктура: сохранить/создать были внизу, после сетки тиражей —
           теперь рядом с названием, чтобы не искать кнопку под таблицей. -->
      <div class="flex flex-wrap items-start gap-4">
        <div class="min-w-0 flex-1">
          <InputText
            v-if="canEdit" v-model="item.name" fluid
            class="!text-lg !font-medium" :placeholder="t('price.namePlaceholder')"
          />
          <h2 v-else class="truncate text-xl font-medium">{{ item.name }}</h2>
        </div>
        <label v-if="canEdit" class="flex shrink-0 items-center gap-2 pt-2.5 text-sm">
          <Checkbox v-model="item.active" binary /> {{ t('price.activeLabel') }}
        </label>
        <div v-if="canEdit" class="flex shrink-0 gap-2">
          <Button :label="isNew ? t('price.createItem') : t('common.save')" :loading="busy" @click="$emit('save')" />
          <Button v-if="isNew" :label="t('common.cancel')" severity="secondary" text @click="$emit('cancel')" />
        </div>
      </div>

      <div class="mt-3 flex flex-wrap items-center gap-2">
        <SelectButton
          v-if="canEdit" v-model="item.is_outsource" :options="outsourceOptions"
          option-label="label" option-value="value" :allow-empty="false"
        />
        <template v-else-if="!isNew">
          <Tag v-if="item.is_outsource" :value="t('price.outsourceTag')" severity="success" />
          <Tag v-else :value="t('price.ownTag')" severity="secondary" />
        </template>
        <Tag v-if="!item.active" :value="t('price.inactiveTag')" severity="danger" />
      </div>

      <div class="mt-5 grid grid-cols-2 gap-5">
        <label class="block">
          <span class="label">{{ t('price.groupLabel') }}</span>
          <Select
            v-model="item.group_id" :options="groupOptions" option-label="name"
            option-value="id" :disabled="!canEdit" fluid class="mt-1"
          />
        </label>
        <label class="block">
          <span class="label">{{ t('price.unitLabel') }}</span>
          <InputText v-model="item.unit" :disabled="!canEdit" fluid class="mt-1" :placeholder="t('price.unitPlaceholder')" />
        </label>
      </div>

      <div class="mt-5 grid grid-cols-2 gap-5">
        <div>
          <span class="label">{{ t('price.photoLabel') }}</span>
          <div class="mt-1 flex items-center gap-3">
            <Transition name="photo-fade" mode="out-in">
              <img
                v-if="item.image" key="photo" :src="item.image" alt=""
                class="h-16 w-16 rounded-lg border border-rule object-cover"
              >
              <div
                v-else key="placeholder"
                class="flex h-16 w-16 items-center justify-center rounded-lg border border-dashed border-rule text-xs text-ink45"
              >{{ t('price.noPhoto') }}</div>
            </Transition>
            <div v-if="canEdit" class="flex flex-col items-start gap-1.5">
              <input ref="fileInput" type="file" accept="image/*" class="hidden" @change="onImageChange">
              <Button
                :label="t('price.uploadPhoto')" size="small" severity="secondary" outlined
                @click="fileInput?.click()"
              />
              <button
                v-if="item.image" type="button" class="text-xs text-ink45 underline"
                @click="item.image = null"
              >{{ t('common.remove') }}</button>
            </div>
          </div>
          <p v-if="imageError" class="mt-1 text-xs" style="color: var(--color-flag)">{{ imageError }}</p>
        </div>
        <label class="block">
          <span class="label">{{ t('price.colorsLabel') }}</span>
          <InputTags
            v-model="item.colors" :disabled="!canEdit" fluid class="mt-1"
            :placeholder="t('price.colorsPlaceholder')"
          />
        </label>
      </div>

      <!-- Три числа, из которых складывается цена. Закупка и наценка только
           для тех, кто видит финансы: это тот же класс данных, что прибыль. -->
      <!-- 91px в три колонки на телефоне — сумму в 7 цифр не видно
           и не поправить. Один столбец до sm, три — от планшета. -->
      <div class="mt-5 grid gap-4" :class="canSeeCost ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1'">
        <div class="rounded-xl border border-rule px-4 py-3">
          <div class="label">{{ t('price.retail') }}</div>
          <InputText
            v-if="canEdit" class="num mt-1" inputmode="numeric" fluid
            :model-value="String(item.price)"
            @update:model-value="item.price = maskMoney(String($event ?? ''))"
          />
          <div v-else class="num mt-1 text-xl font-medium">{{ money(item.price) }}</div>
        </div>
        <template v-if="canSeeCost">
          <div class="rounded-xl border border-rule px-4 py-3">
            <div class="label">{{ t('price.cost') }}</div>
            <InputText
              v-if="canEdit" class="num mt-1" inputmode="numeric" fluid
              placeholder="—"
              :model-value="String(item.cost ?? '')"
              @update:model-value="item.cost = maskMoney(String($event ?? ''))"
            />
            <div v-else class="num mt-1 text-xl font-medium">
              {{ item.cost != null ? money(item.cost) : '—' }}
            </div>
          </div>
          <div class="rounded-xl border border-rule px-4 py-3">
            <div class="label">{{ t('price.markup') }}</div>
            <div class="num mt-1 text-xl font-medium" :style="itemMarkup ? { color: 'var(--color-spot)' } : undefined">
              {{ times(itemMarkup) }}
            </div>
          </div>
        </template>
      </div>

      <div class="label mb-2 mt-7">{{ t('price.tiersLabel') }}</div>

      <DataTable :value="tiers" data-key="__k">
        <template #empty>
          <span v-if="unmask(item.price)" class="text-ink70">
            {{ t('price.noTiersWithPrice', { price: money(item.price) }) }}
          </span>
          <span v-else class="text-ink70">
            {{ t('price.noTiersNoPrice') }}
          </span>
        </template>

        <Column :header="t('price.tierColumn')" style="width: 190px">
          <template #body="{ index }">
            <div class="flex items-center gap-2">
              <span class="text-sm text-ink45">{{ t('price.from') }}</span>
              <InputText
                class="num" style="width: 96px" inputmode="decimal" :disabled="!canEdit"
                :model-value="String(tiers[index]!.min_qty)"
                :aria-label="t('price.tierRowAria', { row: index + 1 })"
                @update:model-value="tiers[index]!.min_qty = maskQty(String($event ?? ''))"
              />
              <span class="text-sm text-ink45">{{ item.unit }}</span>
            </div>
          </template>
        </Column>

        <Column v-if="canSeeCost" :header="t('price.cost')" style="width: 150px">
          <template #body="{ index, data }">
            <InputText
              v-if="canEdit" class="num" inputmode="numeric" fluid placeholder="—"
              :model-value="String(tiers[index]!.cost ?? '')"
              :aria-label="t('price.costRowAria', { row: index + 1 })"
              @update:model-value="tiers[index]!.cost = maskMoney(String($event ?? ''))"
            />
            <span v-else class="num block text-ink70">{{ data.cost == null ? '—' : money(data.cost) }}</span>
          </template>
        </Column>

        <Column :header="t('price.saleColumn')" style="width: 170px">
          <template #body="{ index }">
            <InputText
              class="num" inputmode="numeric" fluid :disabled="!canEdit"
              :model-value="String(tiers[index]!.price)"
              :aria-label="t('price.priceRowAria', { row: index + 1 })"
              @update:model-value="tiers[index]!.price = maskMoney(String($event ?? ''))"
            />
          </template>
        </Column>

        <Column v-if="canSeeCost" :header="t('price.markup')" style="width: 110px">
          <template #body="{ data }">
            <span class="num block" :style="data.cost ? { color: 'var(--color-spot)' } : undefined">
              {{ times(markupOf(data.price, data.cost)) }}
            </span>
          </template>
        </Column>

        <Column style="width: 130px">
          <template #body="{ index }">
            <div class="flex items-center justify-end gap-1">
              <Tag v-if="risesAt(index)" :value="t('price.pricierTag')" severity="danger"
                   v-tooltip.left="t('price.pricierTooltip')" />
              <Button
                v-if="canEdit" severity="danger" text rounded size="small"
                :aria-label="t('price.removeTierAria', { row: index + 1 })"
                v-tooltip.top="t('price.removeTierTooltip')" @click="dropTier(index)"
              >✕</Button>
            </div>
          </template>
        </Column>
      </DataTable>

      <div v-if="canEdit" class="mt-5 flex flex-wrap items-center gap-2 border-t border-rule pt-5">
        <Button :label="t('price.addTier')" severity="secondary" outlined @click="addTier" />
        <Button
          v-if="canSeeCost" :label="t('price.applyMarkupButton')"
          severity="secondary" outlined @click="applyMarkup()"
        />
      </div>
    </template>
  </Card>
</template>
