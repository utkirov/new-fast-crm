<script setup lang="ts">
import { money, date } from '~~/shared/format'

/**
 * Динамика суммы договоров по дням периода. Без библиотеки графиков —
 * это единственная диаграмма во всём приложении, ставить ради неё
 * Chart.js незачем: SVG и разметка укладываются в один компонент.
 *
 * Точный подсчёт — в native <title> на каждом столбце, а не в своей
 * всплывашке: это доступнее и не тянет JS-обработку наведения.
 *
 * <title> читает только мышь: у SVG-фигуры своего фокуса нет, и с
 * клавиатуры до конкретного дня было не добраться. Тот же текст — ещё
 * и в aria-label с tabindex на каждом столбце: фокус подсвечивается
 * общим :focus-visible из main.css, а скринридер объявляет ровно то,
 * что видит наводящий мышь.
 */
const { t } = useI18n()
const props = defineProps<{
  points: { day: string, revenue: number | string, orders_count: number }[]
}>()

const W = 600
const H = 120
const GAP = 2

const values = computed(() => props.points.map(p => Number(p.revenue)))
const max = computed(() => Math.max(1, ...values.value))
const hasData = computed(() => values.value.some(v => v > 0))

const bars = computed(() => {
  const n = props.points.length || 1
  const w = W / n
  return props.points.map((p, i) => {
    const v = Number(p.revenue)
    const h = Math.round((v / max.value) * (H - 4))
    return {
      key: p.day,
      x: i * w + GAP / 2,
      y: H - h,
      w: Math.max(0, w - GAP),
      h,
      title: `${date(p.day)}: ${money(v)} · ${p.orders_count} ${t(p.orders_count === 1 ? 'summary.trendOrdersOne' : 'summary.trendOrdersMany')}`,
    }
  })
})

/** Подписи оси — только первый, средний и последний день: на 30 столбцах
    подпись под каждым слиплась бы в нечитаемую полосу. */
const axis = computed(() => {
  const n = props.points.length
  if (n === 0) return []
  const idx = n > 2 ? [0, Math.floor((n - 1) / 2), n - 1] : [...Array(n).keys()]
  return [...new Set(idx)].map(i => ({ i, label: date(props.points[i]!.day).slice(0, 5) }))
})
</script>

<template>
  <div>
    <svg
      v-if="hasData" :viewBox="`0 0 ${W} ${H}`" class="block w-full" style="height: 120px"
      preserveAspectRatio="none" role="group" :aria-label="t('summary.trendAriaLabel')"
    >
      <line x1="0" :y1="H - 0.5" :x2="W" :y2="H - 0.5" stroke="var(--color-rule)" />
      <rect
        v-for="b in bars" :key="b.key" tabindex="0" role="img" :aria-label="b.title"
        :x="b.x" :y="b.y" :width="b.w" :height="b.h" rx="1.5"
        fill="var(--color-spot)"
      >
        <title>{{ b.title }}</title>
      </rect>
    </svg>
    <p v-else class="py-8 text-center text-sm text-ink45">{{ t('summary.trendEmpty') }}</p>

    <div v-if="hasData" class="mt-2 flex justify-between text-xs text-ink45">
      <span v-for="a in axis" :key="a.i">{{ a.label }}</span>
    </div>
  </div>
</template>
