<script setup lang="ts">
import { type ManagedUser, ROLES, type Role } from '~~/shared/types'

const { t } = useI18n()
const roleOptions = computed(() => ROLES.map(value => ({ value, label: t(`role.${value}`) })))

const { user: me } = useUserSession()
const { data: users, refresh } = await useFetch<ManagedUser[]>('/api/users')

const fresh = reactive({ login: '', name: '', role: 'manager' as Role, password: '' })
/** Новый пароль вводится отдельно от карточки: пустое поле — пароль не трогаем. */
const passwords = reactive<Record<number, string>>({})
const error = ref('')
const busy = ref(false)

async function act(fn: () => Promise<unknown>) {
  error.value = ''
  busy.value = true
  try {
    await fn()
    await refresh()
  } catch (e) {
    error.value = apiError(e)
  } finally {
    busy.value = false
  }
}

const add = () => act(async () => {
  await $fetch<{ id: number }>('/api/users', { method: 'POST', body: { ...fresh } })
  Object.assign(fresh, { login: '', name: '', role: 'manager', password: '' })
})

const save = (u: ManagedUser) => act(async () => {
  await $fetch<{ ok: boolean }>(`/api/users/${u.id}`, {
    method: 'PATCH',
    body: { name: u.name, role: u.role, active: u.active, password: passwords[u.id] ?? '' },
  })
  passwords[u.id] = ''
})
</script>

<template>
  <div class="max-w-5xl">
    <p class="mb-6 max-w-prose text-sm text-ink70">
      {{ t('settings.passwordExplain') }}
    </p>

    <!-- Реструктура: форма нового пользователя была под таблицей — теперь
         над ней, в своей карточке, а не наравне с таблицей действующих. -->
    <form class="p-card-plain mb-6 p-5" @submit.prevent="add">
      <div class="label mb-3">{{ t('settings.newUser') }}</div>
      <div class="flex flex-wrap items-end gap-3">
        <label style="width: 160px">
          <span class="label">{{ t('settings.login') }}</span>
          <InputText v-model="fresh.login" required autocomplete="off" fluid class="mt-1" />
        </label>
        <label class="min-w-48 flex-1">
          <span class="label">{{ t('settings.name') }}</span>
          <InputText v-model="fresh.name" required fluid class="mt-1" />
        </label>
        <label style="width: 170px">
          <span class="label">{{ t('settings.role') }}</span>
          <Select v-model="fresh.role" :options="roleOptions" option-label="label" option-value="value" fluid class="mt-1" />
        </label>
        <label style="width: 200px">
          <span class="label">{{ t('client.password') }}</span>
          <Password
            :prompt-label="t('client.enterPassword')"
            v-model="fresh.password" :feedback="false" toggle-mask fluid
            required autocomplete="new-password" input-class="mt-1"
          />
        </label>
        <Button type="submit" :label="t('settings.addUser')" :loading="busy" />
      </div>
      <p class="mt-3 text-xs text-ink45">{{ t('settings.passwordMinLength') }}</p>
    </form>

    <Transition name="form-error">
      <div v-if="error" class="mb-4">
        <Message severity="error" variant="simple" size="small">{{ error }}</Message>
      </div>
    </Transition>

    <div class="p-card-plain overflow-hidden">
      <DataTable :value="users ?? []" data-key="id">
        <Column field="login" :header="t('settings.login')" style="width: 150px">
          <template #body="{ data: u }"><span class="num !text-left">{{ u.login }}</span></template>
        </Column>
        <Column :header="t('settings.name')">
          <template #body="{ data: u }"><InputText v-model="u.name" fluid /></template>
        </Column>
        <Column :header="t('settings.role')" style="width: 180px">
          <template #body="{ data: u }">
            <Select
              v-model="u.role" :options="roleOptions" option-label="label" option-value="value"
              :disabled="u.id === me?.id" fluid
            />
          </template>
        </Column>
        <Column :header="t('settings.active')" style="width: 130px">
          <template #body="{ data: u }">
            <div class="flex items-center gap-2 text-sm">
              <Checkbox v-model="u.active" binary :disabled="u.id === me?.id" />
              <span>{{ u.active ? t('common.yes') : t('common.no') }}</span>
            </div>
          </template>
        </Column>
        <Column :header="t('client.newPassword')" style="width: 210px">
          <template #body="{ data: u }">
            <Password
              :prompt-label="t('client.enterPassword')"
              v-model="passwords[u.id]" :feedback="false" toggle-mask fluid
              :placeholder="t('settings.keepPassword')" autocomplete="new-password"
            />
          </template>
        </Column>
        <Column style="width: 140px">
          <template #body="{ data: u }">
            <Button :label="t('common.save')" size="small" severity="secondary" outlined
                    :loading="busy" @click="save(u)" />
          </template>
        </Column>
      </DataTable>
    </div>
  </div>
</template>
