<script setup lang="ts">
definePageMeta({ layout: 'portal', title: 'portal.loginTitle' })

const { t } = useI18n()
const phone = ref('')
const password = ref('')
const error = ref('')
const busy = ref(false)

const { fetch: refreshSession } = useUserSession()

async function submit() {
  error.value = ''
  busy.value = true
  try {
    await $fetch<{ ok: boolean }>('/api/portal/login', {
      method: 'POST', body: { phone: phone.value, password: password.value },
    })
    await refreshSession()
    await navigateTo('/portal')
  } catch (e) {
    error.value = apiError(e)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <!-- Реструктура: форма стояла голой на холсте — теперь в карточке,
       как форма входа сотрудника и любая другая форма в системе. -->
  <div class="mx-auto max-w-sm py-8">
    <form class="p-card-plain flex flex-col gap-4 p-7" @submit.prevent="submit">
      <div>
        <h1 class="text-xl font-medium">{{ t('portal.loginTitle') }}</h1>
        <p class="mt-1.5 text-sm text-ink70">
          {{ t('portal.loginIntro') }}
        </p>
      </div>
      <label class="block">
        <span class="label">{{ t('common.phone') }}</span>
        <InputText
          class="num !text-left mt-1" inputmode="tel" placeholder="+998 90 000-00-00"
          autocomplete="username" required fluid
          :model-value="phone"
          @update:model-value="phone = maskPhone(String($event ?? ''))"
        />
      </label>
      <label class="block">
        <span class="label">{{ t('client.password') }}</span>
        <Password
          :prompt-label="t('client.enterPassword')"
          v-model="password" :feedback="false" toggle-mask fluid class="mt-1"
          input-class="w-full" autocomplete="current-password" required
        />
      </label>

      <Transition name="form-error">
        <div v-if="error">
          <Message severity="error" variant="simple" size="small">{{ error }}</Message>
        </div>
      </Transition>

      <Button type="submit" :label="t('auth.submit')" :loading="busy" class="mt-1" />
    </form>
  </div>
</template>
