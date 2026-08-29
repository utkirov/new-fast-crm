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
  clock: 'ph:clock',
  alert: 'ph:warning',
  money: 'ph:coins',
  check: 'ph:check-circle',
  users: 'ph:users',
  box: 'ph:package',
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
        <Icon :name="ICONS[icon]" size="15" />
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
