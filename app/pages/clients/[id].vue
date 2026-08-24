<script setup lang="ts">
import { type Client, CLIENT_TYPES, LANGS } from '~~/shared/types'
import { money, percent } from '~~/shared/format'

definePageMeta({ title: 'Клиент' })

const route = useRoute()
const { user } = useUserSession()
const isDirector = computed(() => user.value?.role === 'director')

// Карточка и создание — одна форма: /clients/new попадает сюда же.
const isNew = computed(() => route.params.id === 'new')

const blank = {
  name: '', type: 'legal', phone: '', inn: '', bank_details: '',
  lang: 'ru', note: '', active: true, start_amount: '0', manual_discount: '',
}
const form = reactive({ ...blank })
const client = ref<Client | null>(null)

if (!isNew.value) {
  const { data } = await useFetch<Client>(`/api/clients/${route.params.id}`)
  client.value = data.value ?? null
  if (data.value) {
    Object.assign(form, {
      name: data.value.name,
      type: data.value.type,
      phone: data.value.phone ?? '',
      inn: data.value.inn ?? '',
      bank_details: data.value.bank_details ?? '',
      lang: data.value.lang,
      note: data.value.note ?? '',
      active: data.value.active,
      start_amount: String(data.value.start_amount ?? '0'),
      manual_discount: data.value.manual_discount === null ? '' : String(data.value.manual_discount),
    })
  }
}

const error = ref('')
const busy = ref(false)

async function save() {
  error.value = ''
  busy.value = true
  try {
    // Директорские поля не отправляем вовсе — сервер иначе ответит 403.
    const body: Record<string, unknown> = { ...form }
    if (!isDirector.value) {
      delete body.start_amount
      delete body.manual_discount
    }
    if (isNew.value) {
      const { id } = await $fetch<{ id: number }>('/api/clients', { method: 'POST', body })
      await navigateTo(`/clients/${id}`)
    } else {
      await $fetch<{ ok: boolean }>(`/api/clients/${route.params.id}`, { method: 'PATCH', body })
      await navigateTo('/clients')
    }
  } catch (e) {
    error.value = apiError(e)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="max-w-3xl">
    <div class="label mb-1">
      <NuxtLink to="/clients" class="hover:text-ink">Клиенты</NuxtLink>
    </div>
    <h1 class="mb-6 text-2xl font-medium">{{ isNew ? 'Новый клиент' : form.name }}</h1>

    <div v-if="client" class="sheet mb-6 flex gap-10 border border-rule px-5 py-4">
      <div>
        <div class="label">Накоплено за всё время</div>
        <div class="num mt-1 text-lg">{{ money(client.accumulated) }}</div>
      </div>
      <div>
        <div class="label">Действующая скидка</div>
        <div class="num mt-1 text-lg">{{ percent(client.discount) }}</div>
      </div>
      <p class="max-w-xs self-center text-sm text-ink70">
        Скидка попадёт в новые заказы. В уже созданных она заморожена и не пересчитывается.
      </p>
    </div>

    <form class="sheet border border-rule p-6" @submit.prevent="save">
      <div class="grid grid-cols-2 gap-5">
        <label class="col-span-2 block">
          <span class="label">Название</span>
          <input v-model="form.name" class="input mt-1" required>
        </label>

        <label class="block">
          <span class="label">Тип</span>
          <select v-model="form.type" class="input mt-1">
            <option v-for="(label, value) in CLIENT_TYPES" :key="value" :value="value">{{ label }}</option>
          </select>
        </label>

        <label class="block">
          <span class="label">Телефон</span>
          <input v-model="form.phone" class="input mt-1" placeholder="+998 90 000-00-00">
        </label>

        <label class="block">
          <span class="label">ИНН</span>
          <input v-model="form.inn" class="input mt-1">
        </label>

        <label class="block">
          <span class="label">Язык чека</span>
          <select v-model="form.lang" class="input mt-1">
            <option v-for="(label, value) in LANGS" :key="value" :value="value">{{ label }}</option>
          </select>
        </label>

        <label class="col-span-2 block">
          <span class="label">Банковские реквизиты</span>
          <textarea v-model="form.bank_details" rows="2" class="input mt-1" />
        </label>

        <template v-if="isDirector">
          <label class="block">
            <span class="label">Оборот до системы</span>
            <input v-model="form.start_amount" class="input num mt-1" inputmode="numeric">
            <span class="mt-1 block text-xs text-ink45">Идёт в накопление и влияет на уровень скидки.</span>
          </label>

          <label class="block">
            <span class="label">Индивидуальная скидка, %</span>
            <input v-model="form.manual_discount" class="input num mt-1" inputmode="numeric" placeholder="по уровню">
            <span class="mt-1 block text-xs text-ink45">Пусто — скидка считается по накоплению.</span>
          </label>
        </template>

        <label class="col-span-2 block">
          <span class="label">Заметка</span>
          <textarea v-model="form.note" rows="2" class="input mt-1" />
        </label>

        <label v-if="!isNew" class="col-span-2 flex items-center gap-2 text-sm">
          <input v-model="form.active" type="checkbox">
          Клиент работает с нами
        </label>
      </div>

      <p v-if="error" class="mt-5 text-sm text-flag">{{ error }}</p>

      <div class="mt-6 flex gap-3">
        <button type="submit" class="btn" :disabled="busy">
          {{ busy ? 'Сохраняем…' : isNew ? 'Создать клиента' : 'Сохранить' }}
        </button>
        <NuxtLink to="/clients" class="btn-ghost">Отмена</NuxtLink>
      </div>
    </form>
  </div>
</template>
