<script setup lang="ts">
/**
 * Статус полосой заполнения: «прошли 2 из 4 этапов».
 *
 * В строке таблицы это читается без памяти о том, что означает каждый цвет.
 * Контрольная шкала осталась там, где стоит крупно и одна, — в карточке
 * заказа и в шапке колонки на доске: там она работает как знак, а не
 * как ячейка для беглого просмотра.
 */
defineProps<{ milestone: number, name: string }>()

/** Этапов всегда четыре, как и клеток шкалы. */
const STEPS = 4
</script>

<template>
  <span class="flex items-center gap-2.5">
    <span class="track" :class="{ done: milestone >= STEPS }">
      <i :style="{ width: `${Math.min(milestone, STEPS) / STEPS * 100}%` }" />
    </span>
    <span class="text-sm">{{ name }}</span>
    <span class="num text-xs text-ink45">{{ milestone }}/{{ STEPS }}</span>
  </span>
</template>
