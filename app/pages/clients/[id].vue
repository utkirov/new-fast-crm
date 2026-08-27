<script setup lang="ts">
import { type Client, CLIENT_TYPES, LANGS } from '~~/shared/types'
import { money, percent, dateInput } from '~~/shared/format'

definePageMeta({ title: 'Клиент' })

const route = useRoute()
const { user } = useUserSession()
const isDirector = computed(() => user.value?.role === 'director')

// Карточка и создание — одна форма: /clients/new попадает сюда же.
const isNew = computed(() => route.params.id === 'new')

const blank = {
  name: '', type: 'person', phone: '', telegram: '', referred_by: '',
  birthday: '', note: '', lang: 'ru', active: true,
  contact_name: '', contact_role: '', inn: '', bank_details: '',
  start_amount: '0', manual_discount: '',
}
const form = reactive({ ...blank })
const client = ref<Client | null>(null)

/** Физлицо и юрлицо различаются набором полей, а не отдельной сущностью. */
const legal = computed(() => form.type === 'legal')

if (!isNew.value) {
  const { data } = await useFetch<Client>(`/api/clients/${route.params.id}`)
  client.value = data.value ?? null
  const c = data.value as Record<string, any> | null
  if (c) {
    Object.assign(form, {
      ...blank,
      name: c.name, type: c.type, lang: c.lang, active: c.active,
      phone: c.phone ?? '', telegram: c.telegram ?? '', referred_by: c.referred_by ?? '',
      birthday: dateInput(c.birthday), note: c.note ?? '',
      contact_name: c.contact_name ?? '', contact_role: c.contact_role ?? '',
      inn: c.inn ?? '', bank_details: c.bank_details ?? '',
      start_amount: String(c.start_amount ?? '0'),
      manual_discount: c.manual_discount === null ? '' : String(c.manual_discount),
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

    <div v-if="client" class="card mb-6 flex gap-10 px-5 py-4">
      <div>
        <div class="label">Накоплено за всё время</div>
        <div class="num mt-1 text-lg">{{ money(client.accumulated) }}</div>
      </div>
      <div>
        <div class="label">Действующая скидка</div>
        <div class="num mt-1 text-lg">{{ percent(client.discount) }}</div>
      </div>
      <p class="max-w-xs self-center text-sm text-ink70">
        Скидка накопительная — 1% от суммы заказа. В созданных заказах она
        заморожена и не пересчитывается.
      </p>
    </div>

    <form class="card p-6" @submit.prevent="save">
      <label class="mb-5 block max-w-56">
        <span class="label">Тип клиента</span>
        <select v-model="form.type" class="input mt-1">
          <option v-for="(label, value) in CLIENT_TYPES" :key="value" :value="value">{{ label }}</option>
        </select>
      </label>

      <div class="grid grid-cols-2 gap-5">
        <label class="col-span-2 block">
          <span class="label">{{ legal ? 'Название компании' : 'ФИО' }}</span>
          <input v-model="form.name" class="input mt-1" required
                 :placeholder="legal ? 'ООО «Ромашка»' : 'Каримов Алишер Бахтиярович'">
        </label>

        <template v-if="legal">
          <label class="block">
            <span class="label">Ответственное лицо</span>
            <input v-model="form.contact_name" class="input mt-1" placeholder="Каримов Алишер">
          </label>
          <label class="block">
            <span class="label">Роль</span>
            <input v-model="form.contact_role" class="input mt-1" placeholder="Директор, снабженец, дизайнер">
          </label>
        </template>

        <label class="block">
          <span class="label">Телефон</span>
          <input
            class="input num !text-left mt-1" inputmode="tel" placeholder="+998 90 000-00-00"
            :value="form.phone" @input="form.phone = maskPhone(($event.target as HTMLInputElement).value)"
          >
        </label>

        <label class="block">
          <span class="label">Телеграм</span>
          <input
            class="input mt-1" placeholder="@username"
            :value="form.telegram" @input="form.telegram = maskTelegram(($event.target as HTMLInputElement).value)"
          >
        </label>

        <label class="block">
          <span class="label">Кто привёл</span>
          <input v-model="form.referred_by" class="input mt-1" placeholder="Имя, компания или «сам нашёл»">
        </label>

        <label class="block">
          <span class="label">{{ legal ? 'Дата рождения контакта' : 'Дата рождения' }}</span>
          <input v-model="form.birthday" type="date" class="input mt-1">
        </label>

        <label class="col-span-2 block">
          <span class="label">Заметка</span>
          <textarea v-model="form.note" rows="2" class="input mt-1"
                    placeholder="Что важно помнить: как принимает работу, особые требования" />
        </label>
      </div>

      <!-- Реквизиты нужны под счета и ЭСФ, но в ежедневной работе не участвуют. -->
      <details v-if="legal" class="mt-6 border-t border-rule pt-5">
        <summary class="label cursor-pointer select-none">Реквизиты для счетов</summary>
        <div class="mt-4 grid grid-cols-2 gap-5">
          <label class="block">
            <span class="label">ИНН</span>
            <input
              class="input num !text-left mt-1" inputmode="numeric" placeholder="9 цифр"
              :value="form.inn" @input="form.inn = maskInn(($event.target as HTMLInputElement).value)"
            >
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
        </div>
      </details>

      <label v-if="!legal" class="mt-6 block max-w-56">
        <span class="label">Язык чека</span>
        <select v-model="form.lang" class="input mt-1">
          <option v-for="(label, value) in LANGS" :key="value" :value="value">{{ label }}</option>
        </select>
      </label>

      <div v-if="isDirector" class="mt-6 grid grid-cols-2 gap-5 border-t border-rule pt-5">
        <label class="block">
          <span class="label">Оборот до системы</span>
          <input
            class="input num mt-1" inputmode="numeric" placeholder="0"
            :value="form.start_amount" @input="form.start_amount = maskMoney(($event.target as HTMLInputElement).value)"
          >
          <span class="mt-1 block text-xs text-ink45">Идёт в накопление клиента.</span>
        </label>
        <label class="block">
          <span class="label">Индивидуальная скидка, %</span>
          <input
            class="input num mt-1" inputmode="numeric" placeholder="1"
            :value="form.manual_discount" @input="form.manual_discount = maskPercent(($event.target as HTMLInputElement).value)"
          >
          <span class="mt-1 block text-xs text-ink45">Пусто — обычный 1%.</span>
        </label>
      </div>

      <label v-if="!isNew" class="mt-5 flex items-center gap-2 text-sm">
        <input v-model="form.active" type="checkbox">
        Клиент работает с нами
      </label>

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
