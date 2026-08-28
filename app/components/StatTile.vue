<script setup lang="ts">
/**
 * Плитка метрики: иконка и подпись, крупное число, полосковая шкала.
 *
 * Шкала показывает долю от целого — сколько из показанных заказов
 * просрочено, какая часть суммы договоров ещё не оплачена. Ряда значений
 * во времени у этих цифр нет, и рисовать его было бы враньём: полоски
 * держат ту долю, которую реально можно посчитать.
 *
 * share не передан — шкалы нет вовсе, плитка остаётся числом с подписью.
 */
const props = withDefaults(defineProps<{
  label: string
  value: string | number
  /** Пояснение под числом: от чего доля, из чего сумма */
  hint?: string
  /** 0..1 — какую часть шкалы залить */
  share?: number
  tone?: 'spot' | 'flag' | 'info' | 'mute'
  /** Красить само число цветом тревоги: просрочка, долг */
  alarm?: boolean
  icon?: keyof typeof ICONS
}>(), { tone: 'spot' })

const BARS = 28

const ICONS = {
  clock: ['M10 5.5V10l3 1.8', 'M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z'],
  alert: ['M10 7v4', 'M10 13.6h.01', 'M10 3.2 2.8 16.4h14.4L10 3.2Z'],
  money: ['M3.2 5.5h13.6a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H3.2a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1Z', 'M10 12.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4Z'],
  check: ['M6 10.3 8.9 13 14 7.4', 'M10 17.5a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15Z'],
  users: ['M8 9.5a2.75 2.75 0 1 0 0-5.5 2.75 2.75 0 0 0 0 5.5Z', 'M2.75 16.5c0-2.35 2.35-4.25 5.25-4.25s5.25 1.9 5.25 4.25', 'M13.5 4.6a2.75 2.75 0 0 1 0 5.3'],
  box: ['M10 2.8 3.2 6.4v7.2L10 17.2l6.8-3.6V6.4L10 2.8Z', 'M3.2 6.4 10 10l6.8-3.6M10 10v7.2'],
} as const

/* Полосы — заливка, а не текст: здесь идёт исходный оранжевый референса. */
const TONE = {
  spot: 'var(--color-spot)',
  flag: 'var(--color-flag-fill)',
  info: 'var(--color-info)',
  mute: 'var(--color-sage)',
} as const

/** Сколько полосок залить. Ненулевая доля даёт хотя бы одну: иначе
    «есть, но мало» выглядит как «нет». */
const filled = computed(() => {
  const s = props.share
  if (s === undefined || !Number.isFinite(s)) return 0
  const clamped = Math.max(0, Math.min(1, s))
  return clamped > 0 ? Math.max(1, Math.round(clamped * BARS)) : 0
})
</script>

<template>
  <div class="p-card-plain flex flex-col gap-3 p-4">
    <div class="flex items-center gap-2">
      <span v-if="icon" class="card-icon">
        <svg
          width="15" height="15" viewBox="0 0 20 20" fill="none"
          stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"
        >
          <path v-for="d in ICONS[icon]" :key="d" :d="d" />
        </svg>
      </span>
      <span class="label">{{ label }}</span>
    </div>

    <div>
      <div class="num stat-value !text-left" :class="{ flag: alarm }">{{ value }}</div>
      <div v-if="hint" class="mt-1 text-xs text-ink45">{{ hint }}</div>
    </div>

    <div v-if="share !== undefined" class="bars" :style="{ '--bar': TONE[tone] }" aria-hidden="true">
      <i v-for="n in BARS" :key="n" :class="{ on: n <= filled }" />
    </div>
  </div>
</template>
