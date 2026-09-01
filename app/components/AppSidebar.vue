<script setup lang="ts">
import { navFor, type SessionUser } from '~~/shared/types'

const { t, locale, locales, setLocale } = useI18n()

/**
 * Реструктура: горизонтальная шапка вместо бокового меню — тот же список
 * разделов из navFor (права по-прежнему проверяет сервер), просто в один
 * ряд. Группы («Работа», «Справочники», «Управление») были нужны, чтобы
 * разбить пять пунктов в вертикальном столбце; в горизонтальный ряд они
 * не переносятся — пять ссылок подряд читаются без подзаголовков.
 */

/** Иконка раздела — по пути, а не по отдельному полю в NAV: разделов пять,
    заводить под это ещё один справочник незачем. */
const NAV_ICONS: Record<string, string> = {
  '/orders': 'ph:receipt',
  '/clients': 'ph:users',
  '/price': 'ph:tag',
  '/summary': 'ph:chart-bar',
  '/settings': 'ph:gear',
}

const { user, clear } = useUserSession()
const open = useNavDrawer()
const { theme, cycle } = useColorTheme()
const themeLabel = computed(() => t(`theme.${theme.value}`))

/** Второго языка всего два — переключатель просто чередует их, без выпадающего списка. */
const otherLocale = computed(() => locales.value.find(l => l.code !== locale.value))

// Переход по разделу закрывает мобильную панель: иначе на телефоне она
// осталась бы раскрытой над страницей, ради которой её открыли.
const route = useRoute()
watch(() => route.path, () => { open.value = false })

const allowed = computed(() => (user.value ? navFor((user.value as SessionUser).role) : []))

/** Инициалы для кружка: «Демо-директор» → «ДД», одно слово — две буквы. */
const initials = computed(() => {
  const parts = String(user.value?.name ?? '').split(/[\s-]+/).filter(Boolean)
  return (parts.length > 1
    ? parts[0]![0]! + parts[1]![0]!
    : (parts[0] ?? '?').slice(0, 2)
  ).toUpperCase()
})

async function logout() {
  await $fetch('/api/auth/logout', { method: 'POST' })
  await clear()
  await navigateTo('/login')
}
</script>

<template>
  <!-- Подложка только на телефоне: на широком экране панель ничего не
       перекрывает, раскрыта она всегда. -->
  <button
    v-if="open" type="button" class="nav-veil" :aria-label="t('nav.closeMenu')"
    @click="open = false"
  />
  <header class="app-nav">
    <div class="app-nav-row">
      <div class="flex items-center gap-2.5">
        <span class="brand-mark">IN</span>
        <span class="hidden sm:block">
          <span class="block text-sm font-semibold leading-tight">{{ t('app.brand') }}</span>
          <span class="block text-xs leading-tight text-ink45">{{ t('app.tagline') }}</span>
        </span>
      </div>

      <nav class="app-nav-links">
        <NuxtLink v-for="i in allowed" :key="i.path" :to="i.path" class="nav-link">
          <Icon :name="NAV_ICONS[i.path] ?? 'ph:dot'" size="18" />
          <span>{{ t(`nav.${i.path.slice(1)}`) }}</span>
        </NuxtLink>
      </nav>

      <div class="app-nav-actions">
        <button
          v-if="otherLocale" type="button" class="nav-icon-btn"
          v-tooltip.bottom="t('locale.switch')" @click="setLocale(otherLocale.code)"
        >
          <Icon name="ph:translate" size="16" />
        </button>

        <button
          type="button" class="nav-icon-btn"
          v-tooltip.bottom="t('theme.switchTo', { label: themeLabel })" @click="cycle"
        >
          <Icon
            :name="theme === 'system' ? 'ph:monitor' : theme === 'light' ? 'ph:sun' : 'ph:moon'"
            size="16"
          />
        </button>

        <div v-if="user" class="nav-user">
          <span class="side-avatar">{{ initials }}</span>
          <span class="hidden min-w-0 md:block">
            <!-- max-w, а не только truncate: имя — не ограниченная по длине
                 строка из словаря, как подписи разделов, а живой ввод;
                 без потолка ширины flex:none у .nav-user просто раздвинет
                 шапку под самое длинное ФИО, а не обрежет его. -->
            <span class="block max-w-36 truncate text-sm font-medium leading-tight">{{ user.name }}</span>
            <span class="block text-xs leading-tight text-ink45">
              {{ t(`role.${(user as SessionUser).role}`) }}
            </span>
          </span>
          <button
            type="button" class="nav-icon-btn"
            :aria-label="t('user.logout')" v-tooltip.bottom="t('user.logout')" @click="logout"
          >
            <Icon name="ph:sign-out" size="17" />
          </button>
        </div>

        <button
          class="nav-toggle" type="button"
          :aria-label="t('nav.openMenu')" @click="open = !open"
        >
          <Icon name="ph:list" size="20" />
        </button>
      </div>
    </div>

    <!-- Раскрывающаяся панель на телефоне: те же ссылки и кнопки, столбцом. -->
    <nav v-if="open" class="app-nav-mobile">
      <NuxtLink v-for="i in allowed" :key="i.path" :to="i.path" class="nav-link">
        <Icon :name="NAV_ICONS[i.path] ?? 'ph:dot'" size="18" />
        <span>{{ t(`nav.${i.path.slice(1)}`) }}</span>
      </NuxtLink>
      <div class="my-1 border-t border-rule" />
      <button v-if="otherLocale" type="button" class="nav-link" @click="setLocale(otherLocale.code)">
        <Icon name="ph:translate" size="18" /><span>{{ otherLocale.name }}</span>
      </button>
      <button type="button" class="nav-link" @click="cycle">
        <Icon :name="theme === 'system' ? 'ph:monitor' : theme === 'light' ? 'ph:sun' : 'ph:moon'" size="18" />
        <span>{{ themeLabel }}</span>
      </button>
      <button v-if="user" type="button" class="nav-link" @click="logout">
        <Icon name="ph:sign-out" size="18" /><span>{{ t('user.logout') }}</span>
      </button>
    </nav>
  </header>
</template>
