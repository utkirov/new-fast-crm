<script setup lang="ts">
import { type ManagedUser, ROLE_NAMES, type Role } from '~~/shared/types'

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

    <table class="tbl">
      <thead>
        <tr>
          <th style="width: 140px">Логин</th>
          <th>Имя</th>
          <th style="width: 160px">Роль</th>
          <th style="width: 130px">Работает</th>
          <th style="width: 200px">Новый пароль</th>
          <th style="width: 130px" />
        </tr>
      </thead>
      <tbody>
        <tr v-for="u in users" :key="u.id">
          <td class="num !text-left">{{ u.login }}</td>
          <td><input v-model="u.name" class="input"></td>
          <td>
            <select v-model="u.role" class="input" :disabled="u.id === me?.id">
              <option v-for="(label, value) in ROLE_NAMES" :key="value" :value="value">{{ label }}</option>
            </select>
          </td>
          <td>
            <label class="flex items-center gap-2 text-sm">
              <input v-model="u.active" type="checkbox" :disabled="u.id === me?.id">
              {{ u.active ? 'да' : 'нет' }}
            </label>
          </td>
          <td>
            <input v-model="passwords[u.id]" type="password" class="input" placeholder="не менять" autocomplete="new-password">
          </td>
          <td>
            <button class="btn-ghost !px-3 !py-1.5" :disabled="busy" @click="save(u)">Сохранить</button>
          </td>
        </tr>
      </tbody>
    </table>

    <p v-if="error" class="mt-4 text-sm text-flag">{{ error }}</p>

    <form class="sheet mt-8 border border-rule p-5" @submit.prevent="add">
      <div class="label mb-3">Новый пользователь</div>
      <div class="flex items-end gap-3">
        <label style="width: 160px">
          <span class="label">Логин</span>
          <input v-model="fresh.login" class="input mt-1" required autocomplete="off">
        </label>
        <label class="flex-1">
          <span class="label">Имя</span>
          <input v-model="fresh.name" class="input mt-1" required>
        </label>
        <label style="width: 170px">
          <span class="label">Роль</span>
          <select v-model="fresh.role" class="input mt-1">
            <option v-for="(label, value) in ROLE_NAMES" :key="value" :value="value">{{ label }}</option>
          </select>
        </label>
        <label style="width: 200px">
          <span class="label">Пароль</span>
          <input v-model="fresh.password" type="password" class="input mt-1" required autocomplete="new-password">
        </label>
        <button type="submit" class="btn" :disabled="busy">Завести</button>
      </div>
      <p class="mt-3 text-xs text-ink45">Не короче 8 символов.</p>
    </form>
  </div>
</template>
