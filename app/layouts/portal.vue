<script setup lang="ts">
/**
 * Оболочка кабинета клиента.
 *
 * Своя, а не служебная: у клиента нет разделов, ролей и бокового меню —
 * есть его заказы и его деньги. Одна колонка по центру читается и на
 * телефоне, и на настольном экране без второй раскладки.
 */
const { t, locale, locales, setLocale } = useI18n()
const { session, clear } = useUserSession()
const name = computed(() =>
  (session.value as { client?: { name: string } } | null)?.client?.name ?? '')

/** Второго языка всего два — переключатель просто чередует их, без выпадающего списка. */
const otherLocale = computed(() => locales.value.find(l => l.code !== locale.value))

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
          <span class="block text-sm font-semibold leading-tight">{{ t('app.brand') }}</span>
          <span class="block text-xs leading-tight text-ink45">{{ t('portal.tagline') }}</span>
        </span>
      </div>
      <div class="ml-auto flex items-center gap-3">
        <button
          v-if="otherLocale" type="button" class="text-sm text-ink45 underline decoration-rule underline-offset-4 hover:text-ink"
          v-tooltip.top="t('locale.switch')" @click="setLocale(otherLocale.code)"
        >{{ otherLocale.name }}</button>
        <template v-if="name">
          <span class="hidden max-w-40 truncate text-sm text-ink70 sm:block">{{ name }}</span>
          <Button :label="t('user.logout')" severity="secondary" outlined size="small" @click="logout" />
        </template>
      </div>
    </header>

    <main class="portal-body">
      <slot />
    </main>
  </div>
</template>
