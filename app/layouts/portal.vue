<script setup lang="ts">
/**
 * Оболочка кабинета клиента.
 *
 * Своя, а не служебная: у клиента нет разделов, ролей и бокового меню —
 * есть его заказы и его деньги. Одна колонка по центру читается и на
 * телефоне, и на настольном экране без второй раскладки.
 */
const { session, clear } = useUserSession()
const name = computed(() =>
  (session.value as { client?: { name: string } } | null)?.client?.name ?? '')

async function logout() {
  await $fetch('/api/portal/logout', { method: 'POST' })
  await clear()
  await navigateTo('/portal/login')
}
</script>

<template>
  <div class="portal">
    <header class="portal-top">
      <div class="flex items-center gap-2.5">
        <span class="brand-mark">IN</span>
        <span>
          <span class="block text-sm font-semibold leading-tight">INSAFF</span>
          <span class="block text-xs leading-tight text-ink45">Кабинет клиента</span>
        </span>
      </div>
      <div v-if="name" class="ml-auto flex items-center gap-3">
        <span class="hidden text-sm text-ink70 sm:block">{{ name }}</span>
        <Button label="Выйти" severity="secondary" outlined size="small" @click="logout" />
      </div>
    </header>

    <main class="portal-body">
      <slot />
    </main>
  </div>
</template>
