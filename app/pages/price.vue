<script setup lang="ts">
import type { TreeNode } from 'primevue/treenode'
import type { PriceItem, PriceGroup, PriceCategory } from '~~/shared/types'
import { money } from '~~/shared/format'

definePageMeta({ title: 'nav.price' })

const { t } = useI18n()
const { user } = useUserSession()
const canEdit = computed(() => user.value?.role === 'director')
// Закупочная цена — то же, что расход и прибыль: менеджеру её не отдаёт сервер,
// здесь только не рисуем пустые колонки.
const canSeeCost = computed(() => user.value?.role === 'director' || user.value?.role === 'finance')

// Без await: список услуг приходит в разы дольше пустой формы вокруг
// него, и скелет вместо этой формы держится, пока items === undefined — то есть
// до первого ответа сервера, а не до каждого повторного запроса.
const { data: items, refresh } = useFetch<PriceItem[]>('/api/price', {
  query: { all: computed(() => (canEdit.value ? '1' : '')) },
})
const { data: groups, refresh: refreshGroups } = useFetch<PriceGroup[]>('/api/price-groups')
const { data: categories, refresh: refreshCategories } = useFetch<PriceCategory[]>('/api/price-categories')

/**
 * Черновик: числа из базы приходят без разрядов, сразу приводим их к виду
 * маски — иначе поле выглядит иначе до первого нажатия клавиши.
 */
let key = 0
const toDraft = (i: PriceItem): PriceItem => ({
  ...i,
  price: maskMoney(String(i.price)),
  cost: i.cost != null ? maskMoney(String(i.cost)) : null,
  colors: i.colors ?? [],
  tiers: (i.tiers ?? []).map(t => ({
    min_qty: String(Number(t.min_qty)),
    price: maskMoney(String(t.price)),
    cost: t.cost != null ? maskMoney(String(t.cost)) : null,
    __k: ++key,
  })),
})

const draft = ref<PriceItem[]>([])
const selected = ref<number | null>(null)
/** Создание идёт той же карточкой: у новой услуги просто нет id. */
const fresh = ref<PriceItem | null>(null)

/**
 * Ключи дерева — по настоящим id категории/группы/позиции, а не по
 * названию: переименование не должно рвать состояние развёрнутости или
 * подсвечивать не ту ветку. «none» — синтетическое ведро для того, что
 * без категории или без группы, оно тоже должно на что-то указывать.
 */
const catKey = (id: number | null | undefined) => `c${id ?? 'none'}`
const groupKey = (catId: number | null | undefined, groupId: number | null | undefined) =>
  `${catKey(catId)}-g${groupId ?? 'none'}`
const itemKey = (id: number) => `item-${id}`

const expandedKeys = ref<Record<string, boolean>>({})

watch(items, (v) => {
  draft.value = (v ?? []).map(toDraft)
  if (!draft.value.some(i => i.id === selected.value)) {
    const first = draft.value[0] ?? null
    selected.value = first?.id ?? null
    // Ветка выбранной по умолчанию позиции открыта сразу — иначе первым
    // взглядом на страницу было бы полностью свёрнутое дерево без единой
    // видимой услуги. Остальное остаётся свёрнутым: 52 позиции разом —
    // ровно то, что дерево должно было убрать с глаз.
    if (first) {
      expandedKeys.value = {
        [catKey(first.category_id)]: true,
        [groupKey(first.category_id, first.group_id)]: true,
      }
    }
  }
}, { immediate: true })

/**
 * Категория → группа → позиция, три настоящих уровня вместо одной
 * составной подписи «Категория · Группа» у прежнего плоского списка.
 * Сервер уже отдал позиции отсортированными по категории и группе —
 * порядок вставки в Map его и сохраняет, пересортировывать не нужно.
 */
const treeNodes = computed<TreeNode[]>(() => {
  const cats = new Map<string, { label: string, groups: Map<string, { label: string, items: PriceItem[] }> }>()
  for (const i of draft.value) {
    const ck = catKey(i.category_id)
    if (!cats.has(ck)) cats.set(ck, { label: i.category_name ?? t('price.noCategory'), groups: new Map() })
    const cat = cats.get(ck)!
    const gk = groupKey(i.category_id, i.group_id)
    if (!cat.groups.has(gk)) cat.groups.set(gk, { label: i.group_name ?? t('price.noGroup'), items: [] })
    cat.groups.get(gk)!.items.push(i)
  }
  return [...cats].map(([ck, cat]) => ({
    key: ck,
    label: cat.label,
    selectable: false,
    children: [...cat.groups].map(([gk, g]) => ({
      key: gk,
      label: g.label,
      selectable: false,
      children: g.items.map(it => ({ key: itemKey(it.id), label: it.name, selectable: true, data: it })),
    })),
  }))
})

const selectionKeys = computed(() => (selected.value != null ? { [itemKey(selected.value)]: true } : {}))
function onNodeSelect(node: TreeNode) {
  selected.value = (node.data as PriceItem).id
}

const filtering = ref(false)
/** Свёрнутая ветка прячет и совпадение внутри неё — дерево фильтрует
    по всем уровням, но само не разворачивает найденное. Разворачиваем
    сами, иначе поиск честно находит услугу и тут же её же скрывает. */
function onTreeFilter(e: { value: string, filteredNodes: TreeNode[] }) {
  filtering.value = e.value.trim().length > 0
  if (!filtering.value) return
  const next: Record<string, boolean> = {}
  const walk = (nodes: TreeNode[]) => {
    for (const n of nodes) {
      if (n.children?.length) { next[n.key] = true; walk(n.children) }
    }
  }
  walk(e.filteredNodes)
  expandedKeys.value = next
}

const current = computed(() => fresh.value ?? draft.value.find(i => i.id === selected.value) ?? null)
watch(selected, () => { fresh.value = null })

const error = ref('')
const busy = ref(false)
const freshGroup = ref('')
const freshGroupCategory = ref<number | null>(null)
const freshCategory = ref('')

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

function startNew() {
  error.value = ''
  fresh.value = {
    id: 0, name: '', unit: 'шт', price: '', cost: null, is_outsource: false, active: true,
    image: null, colors: [],
    group_id: current.value?.group_id ?? null, tiers: [],
  }
}

const save = () => act(async () => {
  const it = current.value
  if (!it) return
  if (fresh.value) {
    const { id } = await $fetch<{ id: number }>('/api/price', { method: 'POST', body: it })
    fresh.value = null
    selected.value = id
  } else {
    await $fetch<{ ok: boolean }>(`/api/price/${it.id}`, { method: 'PATCH', body: it })
  }
})

const addGroup = () => act(async () => {
  await $fetch<{ id: number }>('/api/price-groups', {
    method: 'POST', body: { name: freshGroup.value, category_id: freshGroupCategory.value },
  })
  freshGroup.value = ''
  freshGroupCategory.value = null
  await refreshGroups()
})

const addCategory = () => act(async () => {
  await $fetch<{ id: number }>('/api/price-categories', { method: 'POST', body: { name: freshCategory.value } })
  freshCategory.value = ''
  await refreshCategories()
})

/** Категорию у существующей группы можно перекладывать прямо из списка. */
const moveGroup = (groupId: number, categoryId: number | null) => act(() =>
  $fetch<{ ok: boolean }>(`/api/price-groups/${groupId}`, { method: 'PATCH', body: { category_id: categoryId } }))

const categoryOptions = computed(() => [
  { id: null as number | null, name: t('price.noCategory') },
  ...(categories.value ?? []),
])
</script>

<template>
  <div>
    <!-- Реструктура: кнопка новой услуги была внутри карточки дерева —
         теперь рядом с заголовком, как кнопка создания на других страницах. -->
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 class="text-2xl font-medium">{{ t('nav.price') }}</h1>
        <p class="mt-2 max-w-prose text-sm text-ink70">
          {{ t('price.intro') }}
        </p>
      </div>
      <Button
        v-if="canEdit" :label="t('price.newItem')" severity="secondary" outlined
        @click="startNew"
      />
    </div>

    <Transition name="form-error">
      <div v-if="error" class="mt-4">
        <Message severity="error" variant="simple" size="small">{{ error }}</Message>
      </div>
    </Transition>

    <!-- Скелет только до первого ответа сервера: items === undefined. Дальше
         список может быть по делу пуст («услуг ещё нет»), и это уже другой,
         настоящий текст, а не заглушка. -->
    <div v-if="items === undefined" class="mt-6 grid grid-cols-1 items-start gap-5 xl:grid-cols-[19rem_minmax(0,1fr)]" aria-hidden="true">
      <Card class="p-card-plain">
        <template #content>
          <Skeleton v-for="i in 8" :key="i" height="1.5rem" class="mb-3" />
        </template>
      </Card>
      <Card class="p-card-plain">
        <template #content>
          <Skeleton width="60%" height="1.75rem" class="mb-5" />
          <Skeleton v-for="i in 3" :key="i" height="2.5rem" class="mb-4" />
        </template>
      </Card>
    </div>

    <div v-else class="mt-6 grid grid-cols-1 items-start gap-5 xl:grid-cols-[19rem_minmax(0,1fr)]">
      <Card class="p-card-plain">
        <template #content>
          <Tree
            v-model:expanded-keys="expandedKeys" :selection-keys="selectionKeys"
            :value="treeNodes" selection-mode="single" filter :filter-placeholder="t('price.searchPlaceholder')"
            scroll-height="30rem" class="!border-0 !p-0"
            @node-select="onNodeSelect" @filter="onTreeFilter"
          >
            <template #default="{ node }">
              <span v-if="!node.data" class="block truncate font-medium">{{ node.label }}</span>
              <span v-else class="flex min-w-0 flex-1 items-center justify-between gap-2">
                <span class="truncate" :class="{ 'text-ink45': !node.data.active }">{{ node.label }}</span>
                <span class="num shrink-0 text-xs text-ink45">{{ money(unmask(node.data.price)) }}</span>
              </span>
            </template>
            <template #empty>
              <span v-if="filtering" class="text-ink70">{{ t('price.noMatch') }}</span>
              <span v-else class="text-ink70">
                {{ t('price.empty') }}
              </span>
            </template>
          </Tree>

          <template v-if="canEdit">
            <form class="mt-3 border-t border-rule pt-4" @submit.prevent="addGroup">
              <label class="label" for="new-group">{{ t('price.newGroup') }}</label>
              <div class="mt-1 flex flex-col gap-2">
                <InputText id="new-group" v-model="freshGroup" required :placeholder="t('price.newGroupPlaceholder')" fluid />
                <div class="flex gap-2">
                  <Select
                    v-model="freshGroupCategory" :options="categoryOptions" option-label="name"
                    option-value="id" :placeholder="t('common.category')" fluid
                  />
                  <Button type="submit" :label="t('common.create')" severity="secondary" outlined :loading="busy" />
                </div>
              </div>
            </form>

            <details class="mt-4 border-t border-rule pt-4">
              <summary class="label cursor-pointer">{{ t('price.categoriesDetails') }}</summary>

              <form class="mt-3 flex gap-2" @submit.prevent="addCategory">
                <InputText v-model="freshCategory" required :placeholder="t('price.newCategoryPlaceholder')" fluid size="small" />
                <Button type="submit" :label="t('common.add')" severity="secondary" text size="small" :loading="busy" />
              </form>

              <div class="mt-3 flex max-h-60 flex-col gap-2 overflow-y-auto">
                <div v-for="g in groups ?? []" :key="g.id" class="flex items-center gap-2">
                  <span class="min-w-0 flex-1 truncate text-sm">{{ g.name }}</span>
                  <Select
                    :model-value="g.category_id" :options="categoryOptions" option-label="name"
                    option-value="id" size="small" style="width: 11rem"
                    @update:model-value="moveGroup(g.id, $event)"
                  />
                </div>
              </div>
            </details>
          </template>
        </template>
      </Card>

      <PriceItemCard
        v-if="current"
        :key="fresh ? 'new' : current.id"
        :item="current" :groups="groups ?? []"
        :can-edit="canEdit" :can-see-cost="canSeeCost"
        :busy="busy" :is-new="!!fresh"
        @save="save" @cancel="fresh = null"
      />
      <Card v-else class="p-card-plain">
        <template #content>
          <p class="py-12 text-center text-ink70">
            {{ t('price.empty') }}
          </p>
        </template>
      </Card>
    </div>
  </div>
</template>
