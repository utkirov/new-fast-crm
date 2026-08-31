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
const { t } = useI18n()
const route = useRoute()
// Заголовок страницы — либо ключ словаря (`page.order`), либо ещё не
// переведённая русская строка: t() на промахе тихо возвращает саму строку.
const title = computed(() => route.meta.title ? t(String(route.meta.title)) : t('app.brand'))
const nav = useNavDrawer()

const { data: period } = await useFetch<{ from: string, to: string }>('/api/period')
</script>

<template>
  <header class="shell-top">
    <Button
      class="nav-toggle" text severity="secondary" size="small"
      :aria-label="t('nav.openMenu')" @click="nav = !nav"
    >
      <Icon name="ph:list" size="18" />
    </Button>
    <NuxtLink to="/orders" class="text-ink45 transition-colors hover:text-ink" :aria-label="t('nav.orders')">
      <Icon name="ph:house" size="17" />
    </NuxtLink>
    <span class="text-ink45">/</span>
    <span class="text-sm font-medium">{{ title }}</span>

    <span
      v-if="period"
      class="ml-auto inline-flex items-center gap-2 rounded-full border border-rule px-3 py-1.5 text-xs text-ink70"
    >
      <Icon name="ph:calendar-blank" size="14" />
      {{ t('common.today') }}: <span class="num">{{ date(period.to) }}</span>
    </span>
  </header>
</template>
