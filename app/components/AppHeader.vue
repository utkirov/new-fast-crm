<script setup lang="ts">
import { navFor, ROLE_NAMES, type SessionUser } from '~~/shared/types'

const { user, clear } = useUserSession()
const router = useRouter()

/** Menubar ждёт свой формат: label + command, а не готовые ссылки. */
const items = computed(() =>
  (user.value ? navFor((user.value as SessionUser).role) : []).map(i => ({
    label: i.label,
    route: i.path,
    command: () => router.push(i.path),
  })),
)

async function logout() {
  await $fetch('/api/auth/logout', { method: 'POST' })
  await clear()
  await navigateTo('/login')
}
</script>

<template>
  <Menubar :model="items" class="app-nav" breakpoint="720px">
    <template #start>
      <NuxtLink to="/" class="mr-7 font-mono text-sm font-medium tracking-[0.12em] text-white">
        INSAFF
      </NuxtLink>
    </template>

    <template #item="{ item, props }">
      <NuxtLink :to="item.route" class="p-menubar-item-link" v-bind="props.action">
        <span>{{ item.label }}</span>
      </NuxtLink>
    </template>

    <template #end>
      <div v-if="user" class="flex items-center gap-4 text-sm">
        <span class="text-white/70">
          {{ user.name }}
          <span class="text-white/40">· {{ ROLE_NAMES[(user as SessionUser).role] }}</span>
        </span>
        <Button label="Выйти" text size="small" class="logout" @click="logout" />
      </div>
    </template>
  </Menubar>
</template>

<style>
/* Menubar даёт поведение — раскладку по ширине, клавиатуру, мобильное меню, —
   а цвета остаются проектными: шапка приложения тёмная, ink. */
.app-nav {
  border: 0;
  border-radius: 0;
  background: var(--color-ink);
  padding: 0 2rem;
  height: 3.5rem;
  gap: 0;
}
.app-nav .p-menubar-root-list { gap: 0.25rem; }

.app-nav .p-menubar-item-link {
  color: rgb(255 255 255 / 0.7);
  border-radius: 6px;
  padding: 0.375rem 0.75rem;
  font-size: 0.875rem;
  /* Переход по разделам — десятки раз в день. Красим только цвет,
     без движения: на таком частом действии оно бы мешало. */
  transition: color 120ms var(--ease-out), background-color 120ms var(--ease-out);
}
.app-nav .p-menubar-item-link:hover,
.app-nav .p-menubar-item.router-link-active .p-menubar-item-link {
  color: #fff;
  background: rgb(255 255 255 / 0.12);
}
.app-nav .p-menubar-item-link:focus-visible { outline: 2px solid #fff; outline-offset: -2px; }

.app-nav .logout { color: rgb(255 255 255 / 0.7); }
.app-nav .logout:hover { color: #fff; background: rgb(255 255 255 / 0.12); }

.app-nav .p-menubar-button { color: rgb(255 255 255 / 0.7); }
</style>
