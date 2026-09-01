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
  <!-- Реструктура: раньше одна карточка по центру серого поля, теперь
       экран пополам — слева знак приложения на акцентной заливке,
       справа форма. Поля и обработчик входа не изменились. -->
  <div class="flex min-h-full flex-col lg:flex-row">
    <div
      class="hidden flex-col items-start justify-center gap-4 p-16 lg:flex lg:w-1/2"
      style="background: var(--color-spot); color: light-dark(#fff, #0f172a)"
    >
      <span
        class="grid h-14 w-14 place-items-center rounded-2xl text-xl font-semibold"
        style="background: light-dark(rgba(255,255,255,0.16), rgba(15,23,42,0.12))"
      >IN</span>
      <div>
        <div class="text-2xl font-semibold leading-tight">{{ t('app.brand') }}</div>
        <div class="mt-1 text-sm opacity-80">{{ t('app.tagline') }}</div>
      </div>
    </div>

    <div class="flex flex-1 items-center justify-center p-6">
      <form class="p-card-plain w-full max-w-80 p-8" @submit.prevent="submit">
        <div class="mb-7 flex items-center gap-2.5 lg:hidden">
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
    </div>
  </div>
</template>
