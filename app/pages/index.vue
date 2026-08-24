<script setup lang="ts">
const { user } = useUserSession()
</script>

<template>
  <div>
    <div class="label mb-1">Фаза 0 — каркас</div>
    <h1 class="mb-2 text-2xl font-medium">Здравствуйте, {{ user?.name }}</h1>
    <p class="mb-8 max-w-prose text-ink70">
      Вход, роли и база данных работают. Разделы наполняются в следующих фазах —
      начните с заказов.
    </p>
    <NuxtLink to="/orders" class="inline-block bg-ink px-4 py-2.5 text-sm text-white transition-opacity hover:opacity-90">
      Перейти к заказам
    </NuxtLink>
  </div>
</template>
