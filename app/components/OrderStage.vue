<script setup lang="ts">
/**
 * Этап заказа средствами кита.
 *
 * Заменяет прежние StatusStrip (четыре клетки CMYK) и StatusBar (полоса).
 * Заказчик попросил весь интерфейс на PrimeVue, поэтому контрольная шкала
 * печатного листа из проекта ушла — вместе с ней ушёл и фирменный элемент,
 * это осознанная плата за единый кит.
 *
 * Плотный вид — ProgressBar в строке таблицы и в шапке колонки на доске.
 * Крупный — Stepper в карточке заказа: там видно не только «сколько
 * пройдено», но и какой этап следующий.
 */
withDefaults(defineProps<{
  milestone: number
  name: string
  /** true — крупный вид со всеми этапами */
  large?: boolean
  stages?: string[]
}>(), {
  large: false,
  stages: () => ['Новый', 'В работе', 'Готов', 'Выдан'],
})

const STEPS = 4
</script>

<template>
  <Stepper v-if="large" :value="String(milestone)" class="order-stage-full">
    <StepList>
      <Step v-for="(s, i) in stages" :key="s" :value="String(i + 1)">{{ s }}</Step>
    </StepList>
  </Stepper>

  <span v-else class="flex items-center gap-2.5">
    <ProgressBar
      :value="Math.min(milestone, STEPS) / STEPS * 100"
      :show-value="false"
      class="order-stage-bar"
    />
    <span class="text-sm">{{ name }}</span>
    <span class="num text-xs text-ink45">{{ milestone }}/{{ STEPS }}</span>
  </span>
</template>
