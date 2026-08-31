<script setup lang="ts">
definePageMeta({ layout: 'blank' })

const { t } = useI18n()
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
    error.value = e?.data?.message ?? t('auth.loginFailed')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <form class="p-card-plain w-full max-w-80 p-8" @submit.prevent="submit">
    <div class="mb-7 flex items-center gap-2.5">
      <span class="brand-mark">IN</span>
      <span>
        <span class="block text-sm font-semibold leading-tight">{{ t('app.brand') }}</span>
        <span class="block text-xs leading-tight text-ink45">{{ t('app.tagline') }}</span>
      </span>
    </div>

    <label class="mb-4 block">
      <span class="label">{{ t('settings.login') }}</span>
      <InputText v-model="login" autofocus autocomplete="username" fluid class="mt-1" />
    </label>

    <label class="mb-6 block">
      <span class="label">{{ t('client.password') }}</span>
      <Password
        :prompt-label="t('client.enterPassword')"
        v-model="password" autocomplete="current-password"
        :feedback="false" toggle-mask fluid input-class="mt-1"
      />
    </label>

    <Transition name="form-error">
      <div v-if="error" class="mb-4">
        <Message severity="error" variant="simple" size="small">{{ error }}</Message>
      </div>
    </Transition>

    <Button
      type="submit" :loading="busy" fluid
      :label="busy ? t('auth.checking') : t('auth.submit')"
    />
  </form>
</template>
