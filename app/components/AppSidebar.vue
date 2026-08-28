<script setup lang="ts">
import { navFor, ROLE_NAMES, type SessionUser } from '~~/shared/types'

/**
 * Боковое меню. Разделы и их видимость по-прежнему берутся из navFor —
 * права проверяет сервер, здесь только удобство навигации.
 *
 * Группы («Работа», «Справочники», «Управление») — способ разложить пять
 * пунктов так, чтобы взгляд не перебирал их подряд. Пустая группа не
 * рисуется: у менеджера «Управление» исчезает целиком.
 */
const GROUPS = [
  { title: 'Работа', paths: ['/orders'] },
  { title: 'Справочники', paths: ['/clients', '/price'] },
  { title: 'Управление', paths: ['/summary', '/settings'] },
] as const

const { user, clear } = useUserSession()
const open = useNavDrawer()

// Переход по разделу закрывает ящик: иначе на телефоне он остался бы
// поверх страницы, ради которой его и открыли.
const route = useRoute()
watch(() => route.path, () => { open.value = false })

const allowed = computed(() => (user.value ? navFor((user.value as SessionUser).role) : []))

const groups = computed(() =>
  GROUPS.map(g => ({
    title: g.title,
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
    v-if="open" type="button" class="nav-veil" aria-label="Закрыть меню"
    @click="open = false"
  />
  <aside class="shell-side" :class="{ open }">
    <div class="flex items-center gap-2.5 px-4" style="height: 3.5rem">
      <span class="brand-mark">IN</span>
      <span>
        <span class="block text-sm font-semibold leading-tight">INSAFF</span>
        <span class="block text-xs leading-tight text-ink45">Типография</span>
      </span>
    </div>

    <nav class="side-nav">
      <template v-for="g in groups" :key="g.title">
        <div class="side-group">{{ g.title }}</div>
        <NuxtLink v-for="i in g.items" :key="i.path" :to="i.path" class="side-link">
          <NavIcon :path="i.path" />
          <span>{{ i.label }}</span>
        </NuxtLink>
      </template>
    </nav>

    <div v-if="user" class="side-user">
      <span class="side-avatar">{{ initials }}</span>
      <span class="min-w-0 flex-1">
        <span class="block truncate text-sm font-medium leading-tight">{{ user.name }}</span>
        <span class="block text-xs leading-tight text-ink45">
          {{ ROLE_NAMES[(user as SessionUser).role] }}
        </span>
      </span>
      <Button
        text
        severity="secondary"
        size="small"
        aria-label="Выйти"
        v-tooltip.top="'Выйти'"
        @click="logout"
      >
        <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5">
          <path d="M12.5 6V4.5A1.5 1.5 0 0 0 11 3H5a1.5 1.5 0 0 0-1.5 1.5v11A1.5 1.5 0 0 0 5 17h6a1.5 1.5 0 0 0 1.5-1.5V14" stroke-linecap="round" />
          <path d="M8 10h9m0 0-2.5-2.5M17 10l-2.5 2.5" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </Button>
    </div>
  </aside>
</template>
