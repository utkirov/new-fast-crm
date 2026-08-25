<script setup lang="ts">
definePageMeta({ layout: 'blank' })

const { fetch: refreshSession } = useUserSession()
const login = ref('')
const password = ref('')
const error = ref('')
const busy = ref(false)

async function submit() {
  error.value = ''
  busy.value = true
  try {
    await $fetch('/api/auth/login', { method: 'POST', body: { login: login.value, password: password.value } })
    await refreshSession()
    await navigateTo('/orders')
  } catch (e: any) {
    error.value = e?.data?.message ?? 'Не удалось войти'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <form class="card w-full max-w-80 p-8" @submit.prevent="submit">
    <div class="label mb-1">Типография</div>
    <h1 class="mb-8 font-mono text-xl font-medium tracking-[0.12em]">INSAFF</h1>

    <label class="mb-4 block">
      <span class="label">Логин</span>
      <input
        v-model="login"
        autofocus
        autocomplete="username"
        class="input mt-1"
      >
    </label>

    <label class="mb-6 block">
      <span class="label">Пароль</span>
      <input
        v-model="password"
        type="password"
        autocomplete="current-password"
        class="input mt-1"
      >
    </label>

    <p v-if="error" class="mb-4 text-sm text-flag">{{ error }}</p>

    <button
      type="submit"
      :disabled="busy"
      class="btn w-full"
    >
      {{ busy ? 'Проверяем…' : 'Войти' }}
    </button>
  </form>
</template>
