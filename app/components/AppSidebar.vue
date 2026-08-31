<script setup lang="ts">
import { navFor, type SessionUser } from '~~/shared/types'

const { t, locale, locales, setLocale } = useI18n()

/**
 * Боковое меню. Разделы и их видимость по-прежнему берутся из navFor —
 * права проверяет сервер, здесь только удобство навигации.
 *
 * Группы («Работа», «Справочники», «Управление») — способ разложить пять
 * пунктов так, чтобы взгляд не перебирал их подряд. Пустая группа не
 * рисуется: у менеджера «Управление» исчезает целиком. Подписи групп и
 * разделов — в i18n, здесь только ключи: nav.groupWork/nav.orders и т. д.
 */
const GROUPS = [
  { key: 'groupWork', paths: ['/orders'] },
  { key: 'groupReference', paths: ['/clients', '/price'] },
  { key: 'groupManage', paths: ['/summary', '/settings'] },
] as const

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

// Переход по разделу закрывает ящик: иначе на телефоне он остался бы
// поверх страницы, ради которой его и открыли.
const route = useRoute()
watch(() => route.path, () => { open.value = false })

const allowed = computed(() => (user.value ? navFor((user.value as SessionUser).role) : []))

const groups = computed(() =>
  GROUPS.map(g => ({
    key: g.key,
    items: allowed.value.filter(i => (g.paths as readonly string[]).includes(i.path)),
  })).filter(g => g.items.length),
)

/** Инициалы для кружка: «Демо-директор» → «ДД», одно слово → две буквы. */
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
  <!-- Подложка только на телефоне: на широком экране меню ничего не
       перекрывает, и ловить тычки мимо нечем. -->
  <button
    v-if="open" type="button" class="nav-veil" :aria-label="t('nav.closeMenu')"
    @click="open = false"
  />
  <aside class="shell-side" :class="{ open }">
    <div class="flex items-center gap-2.5 px-4" style="height: 3.5rem">
      <span class="brand-mark">IN</span>
      <span>
        <span class="block text-sm font-semibold leading-tight">{{ t('app.brand') }}</span>
        <span class="block text-xs leading-tight text-ink45">{{ t('app.tagline') }}</span>
      </span>
    </div>

    <nav class="side-nav">
      <template v-for="g in groups" :key="g.key">
        <div class="side-group">{{ t(`nav.${g.key}`) }}</div>
        <NuxtLink v-for="i in g.items" :key="i.path" :to="i.path" class="side-link">
          <Icon :name="NAV_ICONS[i.path] ?? 'ph:dot'" size="18" />
          <span>{{ t(`nav.${i.path.slice(1)}`) }}</span>
        </NuxtLink>
      </template>
    </nav>

    <button
      v-if="otherLocale" type="button" class="side-link mx-3"
      v-tooltip.top="t('locale.switch')" @click="setLocale(otherLocale.code)"
    >
      <Icon name="ph:translate" size="16" />
      <span>{{ otherLocale.name }}</span>
    </button>

    <button
      type="button" class="side-link mx-3 mb-1"
      v-tooltip.top="t('theme.switchTo', { label: themeLabel })" @click="cycle"
    >
      <Icon
        :name="theme === 'system' ? 'ph:monitor' : theme === 'light' ? 'ph:sun' : 'ph:moon'"
        size="16"
      />
      <span>{{ themeLabel }}</span>
    </button>

    <div v-if="user" class="side-user">
      <span class="side-avatar">{{ initials }}</span>
      <span class="min-w-0 flex-1">
        <span class="block truncate text-sm font-medium leading-tight">{{ user.name }}</span>
        <span class="block text-xs leading-tight text-ink45">
          {{ t(`role.${(user as SessionUser).role}`) }}
        </span>
      </span>
      <Button
        text
        severity="secondary"
        size="small"
        :aria-label="t('user.logout')"
        v-tooltip.top="t('user.logout')"
        @click="logout"
      >
        <Icon name="ph:sign-out" size="17" />
      </Button>
    </div>
  </aside>
</template>
