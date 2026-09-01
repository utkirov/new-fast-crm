<script setup lang="ts">
import type { PriceItem } from '~~/shared/types'
import { money } from '~~/shared/format'

/**
 * Модальный выбор услуги для строки состава — вместо плоского Select со
 * списком из полусотни названий. Один экземпляр на весь редактор состава:
 * какую строку заполнять, редактор помнит сам и слушает событие select.
 *
 * Фото показываем здесь, а не в самой строке таблицы: состав уже плотный —
 * количество, цена, сумма, — а узнавать услугу по картинке нужно один раз,
 * в момент выбора, а не потом на каждый взгляд на строку.
 */
const { t } = useI18n()
const props = defineProps<{ items: PriceItem[] }>()
const visible = defineModel<boolean>('visible', { required: true })
const emit = defineEmits<{ select: [item: PriceItem] }>()

const search = ref('')
const category = ref<string | null>(null)
const searchBox = ref<{ $el: HTMLElement } | null>(null)

watch(visible, (v) => {
  if (!v) { search.value = ''; category.value = null; return }
  nextTick(() => searchBox.value?.$el?.querySelector('input')?.focus())
})

const categories = computed(() => {
  const names = new Set<string>()
  for (const i of props.items) names.add(i.category_name ?? t('price.noCategory'))
  return [...names]
})

const filtered = computed(() => {
  const q = search.value.trim().toLocaleLowerCase('ru')
  return props.items.filter((i) => {
    if (category.value !== null && (i.category_name ?? t('price.noCategory')) !== category.value) return false
    return !q || i.name.toLocaleLowerCase('ru').includes(q)
  })
})

/** Заголовок группы над своей сеткой, только внутри уже отфильтрованного набора. */
const groups = computed(() => {
  const byGroup = new Map<string, PriceItem[]>()
  for (const i of filtered.value) {
    const label = i.group_name ?? t('price.noGroup')
    if (!byGroup.has(label)) byGroup.set(label, [])
    byGroup.get(label)!.push(i)
  }
  return [...byGroup].map(([label, items]) => ({ label, items }))
})

function pick(item: PriceItem) {
  emit('select', item)
  visible.value = false
}
</script>

<template>
  <Dialog v-model:visible="visible" modal :header="t('order.pickServiceTitle')" style="width: 46rem">
    <div class="flex flex-col gap-4">
      <IconField>
        <InputIcon>
          <Icon name="ph:magnifying-glass" size="15" />
        </InputIcon>
        <InputText ref="searchBox" v-model="search" :placeholder="t('price.searchPlaceholder')" fluid />
      </IconField>

      <div v-if="categories.length > 1" class="flex flex-wrap gap-2">
        <Button
          :label="t('common.all')" size="small" :outlined="category !== null"
          :severity="category === null ? undefined : 'secondary'" @click="category = null"
        />
        <Button
          v-for="c in categories" :key="c" :label="c" size="small" :outlined="category !== c"
          :severity="category === c ? undefined : 'secondary'" @click="category = c"
        />
      </div>

      <div class="max-h-[24rem] overflow-y-auto pr-1">
        <p v-if="!filtered.length" class="py-10 text-center text-sm text-ink70">
          {{ t('order.pickerNoMatch') }}
        </p>
        <template v-for="g in groups" :key="g.label">
          <div class="label mb-2 mt-4 first:mt-0">{{ g.label }}</div>
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <button
              v-for="it in g.items" :key="it.id" type="button"
              class="flex flex-col gap-2 rounded-xl border border-rule p-3 text-left transition-colors hover:border-ink45"
              @click="pick(it)"
            >
              <div class="flex h-16 items-center justify-center overflow-hidden rounded-lg border border-dashed border-rule">
                <img v-if="it.image" :src="it.image" alt="" class="h-full w-full object-cover">
                <span v-else class="text-xs text-ink45">{{ t('price.noPhoto') }}</span>
              </div>
              <span class="truncate text-sm font-medium">{{ it.name }}</span>
              <span class="num text-sm text-ink70">{{ money(it.price) }}</span>
            </button>
          </div>
        </template>
      </div>
    </div>
  </Dialog>
</template>
