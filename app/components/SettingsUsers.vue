<script setup lang="ts">
import { type ManagedUser, ROLE_NAMES, type Role } from '~~/shared/types'

const roleOptions = Object.entries(ROLE_NAMES).map(([value, label]) => ({ value, label }))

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
      Пароль хранится только хэшем и наружу не отдаётся — посмотреть его нельзя,
      можно лишь задать новый. Себя нельзя отключить или лишить прав директора:
      иначе в системе не останется никого, кто сможет это починить.
    </p>

    <DataTable :value="users ?? []" data-key="id">
      <Column field="login" header="Логин" style="width: 150px">
        <template #body="{ data: u }"><span class="num !text-left">{{ u.login }}</span></template>
      </Column>
      <Column header="Имя">
        <template #body="{ data: u }"><InputText v-model="u.name" fluid /></template>
      </Column>
      <Column header="Роль" style="width: 180px">
        <template #body="{ data: u }">
          <Select
            v-model="u.role" :options="roleOptions" option-label="label" option-value="value"
            :disabled="u.id === me?.id" fluid
          />
        </template>
      </Column>
      <Column header="Работает" style="width: 130px">
        <template #body="{ data: u }">
          <div class="flex items-center gap-2 text-sm">
            <Checkbox v-model="u.active" binary :disabled="u.id === me?.id" />
            <span>{{ u.active ? 'да' : 'нет' }}</span>
          </div>
        </template>
      </Column>
      <Column header="Новый пароль" style="width: 210px">
        <template #body="{ data: u }">
          <Password
            prompt-label="Введите пароль"
            v-model="passwords[u.id]" :feedback="false" toggle-mask fluid
            placeholder="не менять" autocomplete="new-password"
          />
        </template>
      </Column>
      <Column style="width: 140px">
        <template #body="{ data: u }">
          <Button label="Сохранить" size="small" severity="secondary" outlined
                  :loading="busy" @click="save(u)" />
        </template>
      </Column>
    </DataTable>

    <Transition name="form-error">
      <div v-if="error" class="mt-4">
        <Message severity="error" variant="simple" size="small">{{ error }}</Message>
      </div>
    </Transition>

    <form class="p-card-plain mt-8 p-5" @submit.prevent="add">
      <div class="label mb-3">Новый пользователь</div>
      <div class="flex items-end gap-3">
        <label style="width: 160px">
          <span class="label">Логин</span>
          <InputText v-model="fresh.login" required autocomplete="off" fluid class="mt-1" />
        </label>
        <label class="flex-1">
          <span class="label">Имя</span>
          <InputText v-model="fresh.name" required fluid class="mt-1" />
        </label>
        <label style="width: 170px">
          <span class="label">Роль</span>
          <Select v-model="fresh.role" :options="roleOptions" option-label="label" option-value="value" fluid class="mt-1" />
        </label>
        <label style="width: 200px">
          <span class="label">Пароль</span>
          <Password
            prompt-label="Введите пароль"
            v-model="fresh.password" :feedback="false" toggle-mask fluid
            required autocomplete="new-password" input-class="mt-1"
          />
        </label>
        <Button type="submit" label="Завести" :loading="busy" />
      </div>
      <p class="mt-3 text-xs text-ink45">Не короче 8 символов.</p>
    </form>
  </div>
</template>
