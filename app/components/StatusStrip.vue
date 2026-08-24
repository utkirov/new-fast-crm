<script setup lang="ts">
/**
 * Контрольная шкала печатного листа: жёлтая, голубая, пурпурная, чёрная.
 * Клеток всегда четыре, заполнено — order_statuses.milestone. Промежуточные
 * статусы, когда появятся, разделят клетку с базовым.
 */
defineProps<{ milestone: number, large?: boolean }>()

const CELLS = ['var(--color-y)', 'var(--color-c)', 'var(--color-m)', 'var(--color-k)']
</script>

<template>
  <span class="inline-flex gap-px align-middle">
    <span
      v-for="(color, i) in CELLS"
      :key="i"
      :class="large ? 'h-5 w-5' : 'h-3 w-3'"
      :style="{
        background: i < milestone ? color : 'transparent',
        boxShadow: `inset 0 0 0 1px ${i < milestone ? color : 'var(--color-rule)'}`,
      }"
    />
  </span>
</template>
