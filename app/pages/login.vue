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
  <form class="p-card-plain w-full max-w-80 p-8" @submit.prevent="submit">
    <div class="label mb-1">Типография</div>
    <h1 class="mb-8 font-mono text-xl font-medium tracking-[0.12em]">INSAFF</h1>

    <label class="mb-4 block">
      <span class="label">Логин</span>
      <InputText v-model="login" autofocus autocomplete="username" fluid class="mt-1" />
    </label>

    <label class="mb-6 block">
      <span class="label">Пароль</span>
      <Password
        v-model="password" autocomplete="current-password"
        :feedback="false" toggle-mask fluid input-class="mt-1"
      />
    </label>

    <Message v-if="error" severity="error" variant="simple" size="small" class="mb-4">
      {{ error }}
    </Message>

    <Button
      type="submit" :loading="busy" fluid
      :label="busy ? 'Проверяем…' : 'Войти'"
    />
  </form>
</template>
