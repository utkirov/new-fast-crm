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
 *
 * Название этапа переводится по code (10/20/30/40), а не приходит текстом
 * с сервера: server/db хранит русское order_statuses.name для БД и audit_log,
 * а интерфейсу нужен ключ i18n. Список кодов здесь захардкожен — четыре
 * статуса фиксированы, а появление промежуточных (22, 25…) правило 15
 * оставляет правкой данных и добавлением ключа status.<code>, не сюда.
 */
const { t } = useI18n()

const props = withDefaults(defineProps<{
  milestone: number
  code: number
  /** true — крупный вид со всеми этапами */
  large?: boolean
}>(), {
  large: false,
})

const STEPS = 4
const CODES = [10, 20, 30, 40]

const name = computed(() => t(`status.${props.code}`))
</script>

<template>
  <Stepper v-if="large" :value="String(milestone)" class="order-stage-full">
    <StepList>
      <Step v-for="(c, i) in CODES" :key="c" :value="String(i + 1)">{{ t(`status.${c}`) }}</Step>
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
