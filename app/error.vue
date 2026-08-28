<script setup lang="ts">
/**
 * Своя страница ошибки. Без неё Nuxt показывает служебную страницу
 * на английском со стеком — менеджеру она не говорит ничего.
 */
const props = defineProps<{ error: { statusCode: number, message?: string } }>()

const explain = computed(() => {
  if (props.error.statusCode === 404) return 'Такой страницы нет. Проверьте адрес.'
  // У 403 текст свой и всегда наш — его пишут requireRole и проверка раздела
  // в middleware. Для остальных кодов сообщение техническое, его не показываем.
  if (props.error.statusCode === 403) {
    return props.error.message || 'У вашей роли нет доступа к этому разделу.'
  }
  if (props.error.statusCode === 401) return 'Сессия закончилась. Войдите заново.'
  return 'Что-то сломалось. Попробуйте ещё раз, а если повторится — скажите директору.'
})

const backTo = computed(() => (props.error.statusCode === 401 ? '/login' : '/orders'))
const backLabel = computed(() => (props.error.statusCode === 401 ? 'Ко входу' : 'К заказам'))
</script>

<template>
  <div class="flex min-h-full items-center justify-center px-6">
    <div class="p-card-plain max-w-md p-8 text-center">
      <div class="label mb-2">Ошибка</div>
      <div class="num !text-center text-4xl font-medium">{{ error.statusCode }}</div>
      <p class="mt-4 text-ink70">{{ explain }}</p>
      <Button class="mt-7" :label="backLabel" @click="clearError({ redirect: backTo })" />
    </div>
  </div>
</template>
