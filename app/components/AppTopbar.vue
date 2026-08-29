<script setup lang="ts">
import { date } from '~~/shared/format'

/**
 * Хлебные крошки и дата.
 *
 * Название раздела берётся из definePageMeta({ title }) — оно уже есть
 * у каждой страницы, второй список разделов заводить незачем.
 *
 * «Сегодня» приходит с сервера (app_today, пояс Ташкента), а не из часов
 * браузера: по этой же дате считается просрочка, и разъезжаться им нельзя.
 *
 * Стрелок «назад-вперёд» из референса здесь нет: у браузера они свои,
 * рисовать вторую пару — занимать место ради узнаваемости.
 */
const route = useRoute()
const title = computed(() => String(route.meta.title ?? 'INSAFF'))
const nav = useNavDrawer()

const { data: period } = await useFetch<{ from: string, to: string }>('/api/period')
</script>

<template>
  <header class="shell-top">
    <Button
      class="nav-toggle" text severity="secondary" size="small"
      aria-label="Меню разделов" @click="nav = !nav"
    >
      <Icon name="ph:list" size="18" />
    </Button>
    <NuxtLink to="/orders" class="text-ink45 transition-colors hover:text-ink" aria-label="К заказам">
      <Icon name="ph:house" size="17" />
    </NuxtLink>
    <span class="text-ink45">/</span>
    <span class="text-sm font-medium">{{ title }}</span>

    <span
      v-if="period"
      class="ml-auto inline-flex items-center gap-2 rounded-full border border-rule px-3 py-1.5 text-xs text-ink70"
    >
      <Icon name="ph:calendar-blank" size="14" />
      Сегодня: <span class="num">{{ date(period.to) }}</span>
    </span>
  </header>
</template>
