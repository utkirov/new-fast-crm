<script setup lang="ts">
/**
 * Своя страница ошибки. Без неё Nuxt показывает служебную страницу
 * на английском со стеком — менеджеру она не говорит ничего.
 */
const props = defineProps<{ error: { statusCode: number, message?: string } }>()

// useI18n() здесь безопасен: в отличие от глобального route middleware,
// страница ошибки рендерится уже смонтированным приложением, плагин i18n
// на месте. Сам props.error.message (403 от сервера или middleware) —
// фиксированный русский текст по той же причине, что ROLE_NAMES_RU: она
// написана до того, как здесь стал бы виден выбранный язык.
const { t } = useI18n()

const explain = computed(() => {
  if (props.error.statusCode === 404) return t('error.notFound')
  if (props.error.statusCode === 403) {
    return props.error.message || t('error.forbidden')
  }
  if (props.error.statusCode === 401) return t('error.sessionExpired')
  return t('error.generic')
})

const backTo = computed(() => (props.error.statusCode === 401 ? '/login' : '/orders'))
const backLabel = computed(() => (props.error.statusCode === 401 ? t('error.toLogin') : t('error.toOrders')))
</script>

<template>
  <div class="flex min-h-full items-center justify-center px-6">
    <div class="p-card-plain max-w-md p-8 text-center">
      <div class="label mb-2">{{ t('error.title') }}</div>
      <div class="num !text-center text-4xl font-medium">{{ error.statusCode }}</div>
      <p class="mt-4 text-ink70">{{ explain }}</p>
      <Button class="mt-7" :label="backLabel" @click="clearError({ redirect: backTo })" />
    </div>
  </div>
</template>
