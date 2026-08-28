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
      <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor"
           stroke-width="1.6" stroke-linecap="round">
        <path d="M3.5 6h13M3.5 10h13M3.5 14h13" />
      </svg>
    </Button>
    <NuxtLink to="/orders" class="text-ink45 transition-colors hover:text-ink" aria-label="К заказам">
      <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
        <path d="M3.5 8.2 10 3.2l6.5 5V16a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1V8.2Z" />
      </svg>
    </NuxtLink>
    <span class="text-ink45">/</span>
    <span class="text-sm font-medium">{{ title }}</span>

    <span
      v-if="period"
      class="ml-auto inline-flex items-center gap-2 rounded-full border border-rule px-3 py-1.5 text-xs text-ink70"
    >
      <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
        <rect x="3.2" y="4.5" width="13.6" height="12.3" rx="1.8" />
        <path d="M3.2 8.3h13.6M7 3.2v2.6M13 3.2v2.6" />
      </svg>
      Сегодня: <span class="num">{{ date(period.to) }}</span>
    </span>
  </header>
</template>
