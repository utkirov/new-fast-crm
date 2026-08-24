<script setup lang="ts">
import { navFor, ROLE_NAMES, type SessionUser } from '~~/shared/types'

const { user, clear } = useUserSession()
const route = useRoute()
const items = computed(() => (user.value ? navFor((user.value as SessionUser).role) : []))

async function logout() {
  await $fetch('/api/auth/logout', { method: 'POST' })
  await clear()
  await navigateTo('/login')
}
</script>

<template>
  <header class="bg-ink text-white">
    <div class="mx-auto flex h-14 max-w-[1400px] items-center gap-8 px-6">
      <NuxtLink to="/" class="font-mono text-sm font-medium tracking-[0.12em]">
        INSAFF
      </NuxtLink>

      <nav class="flex items-center gap-1">
        <NuxtLink
          v-for="item in items"
          :key="item.path"
          :to="item.path"
          class="rounded px-3 py-1.5 text-sm transition-colors"
          :class="route.path.startsWith(item.path)
            ? 'bg-white/15 text-white'
            : 'text-white/70 hover:bg-white/10 hover:text-white'"
        >
          {{ item.label }}
        </NuxtLink>
      </nav>

      <div v-if="user" class="ml-auto flex items-center gap-4 text-sm">
        <span class="text-white/70">
          {{ user.name }}
          <span class="text-white/40">· {{ ROLE_NAMES[(user as SessionUser).role] }}</span>
        </span>
        <button class="text-white/70 transition-colors hover:text-white" @click="logout">
          Выйти
        </button>
      </div>
    </div>
  </header>
</template>
