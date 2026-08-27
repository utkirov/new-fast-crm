<script setup lang="ts">
import { type Client, CLIENT_TYPES, LANGS } from '~~/shared/types'
import { money, percent, toIsoDate, fromIsoDate } from '~~/shared/format'

definePageMeta({ title: 'Клиент' })

const route = useRoute()
const { user } = useUserSession()
const isDirector = computed(() => user.value?.role === 'director')

// Карточка и создание — одна форма: /clients/new попадает сюда же.
const isNew = computed(() => route.params.id === 'new')

const blank = {
  name: '', type: 'person', phone: '', telegram: '', referred_by: '',
  birthday: null as Date | null, note: '', lang: 'ru', active: true,
  contact_name: '', contact_role: '', inn: '', bank_details: '',
  start_amount: '0', manual_discount: '',
}
const form = reactive({ ...blank })
const client = ref<Client | null>(null)

/** Физлицо и юрлицо различаются набором полей, а не отдельной сущностью. */
const legal = computed(() => form.type === 'legal')

// Select ждёт массив объектов, а не словарь.
const typeOptions = Object.entries(CLIENT_TYPES).map(([value, label]) => ({ value, label }))
const langOptions = Object.entries(LANGS).map(([value, label]) => ({ value, label }))

if (!isNew.value) {
  const { data } = await useFetch<Client>(`/api/clients/${route.params.id}`)
  client.value = data.value ?? null
  const c = data.value as Record<string, any> | null
  if (c) {
    Object.assign(form, {
      ...blank,
      name: c.name, type: c.type, lang: c.lang, active: c.active,
      phone: c.phone ?? '', telegram: c.telegram ?? '', referred_by: c.referred_by ?? '',
      birthday: fromIsoDate(c.birthday), note: c.note ?? '',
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
    // DatePicker отдаёт Date — сервер принимает только ГГГГ-ММ-ДД.
    const body: Record<string, unknown> = { ...form, birthday: toIsoDate(form.birthday) }
    // Директорские поля не отправляем вовсе — сервер иначе ответит 403.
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

    <div v-if="client" class="p-card-plain mb-6 flex gap-10 px-5 py-4">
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

    <form class="p-card-plain p-6" @submit.prevent="save">
      <label class="mb-5 block max-w-56">
        <span class="label">Тип клиента</span>
        <Select
          v-model="form.type" :options="typeOptions"
          option-label="label" option-value="value" fluid class="mt-1"
        />
      </label>

      <div class="grid grid-cols-2 gap-5">
        <label class="col-span-2 block">
          <span class="label">{{ legal ? 'Название компании' : 'ФИО' }}</span>
          <InputText
            v-model="form.name" required fluid class="mt-1"
            :placeholder="legal ? 'ООО «Ромашка»' : 'Каримов Алишер Бахтиярович'"
          />
        </label>

        <template v-if="legal">
          <label class="block">
            <span class="label">Ответственное лицо</span>
            <InputText v-model="form.contact_name" placeholder="Каримов Алишер" fluid class="mt-1" />
          </label>
          <label class="block">
            <span class="label">Роль</span>
            <InputText v-model="form.contact_role" placeholder="Директор, снабженец" fluid class="mt-1" />
          </label>
        </template>

        <label class="block">
          <span class="label">Телефон</span>
          <InputText
            class="num !text-left mt-1" inputmode="tel" placeholder="+998 90 000-00-00" fluid
            :model-value="form.phone"
            @update:model-value="form.phone = maskPhone(String($event ?? ''))"
          />
        </label>

        <label class="block">
          <span class="label">Телеграм</span>
          <InputText
            class="mt-1" placeholder="@username" fluid
            :model-value="form.telegram"
            @update:model-value="form.telegram = maskTelegram(String($event ?? ''))"
          />
        </label>

        <label class="block">
          <span class="label">Кто привёл</span>
          <InputText v-model="form.referred_by" placeholder="Имя, компания или «сам нашёл»" fluid class="mt-1" />
        </label>

        <label class="block">
          <span class="label">{{ legal ? 'Дата рождения контакта' : 'Дата рождения' }}</span>
          <DatePicker v-model="form.birthday" date-format="dd.mm.yy" show-icon fluid class="mt-1" />
        </label>

        <label class="col-span-2 block">
          <span class="label">Заметка</span>
          <Textarea
            v-model="form.note" rows="2" fluid class="mt-1"
            placeholder="Что важно помнить: как принимает работу, особые требования"
          />
        </label>
      </div>

      <!-- Реквизиты нужны под счета и ЭСФ, но в ежедневной работе не участвуют. -->
      <details v-if="legal" class="mt-6 border-t border-rule pt-5">
        <summary class="label cursor-pointer select-none">Реквизиты для счетов</summary>
        <div class="mt-4 grid grid-cols-2 gap-5">
          <label class="block">
            <span class="label">ИНН</span>
            <InputText
              class="num !text-left mt-1" inputmode="numeric" placeholder="9 цифр" fluid
              :model-value="form.inn"
              @update:model-value="form.inn = maskInn(String($event ?? ''))"
            />
          </label>
          <label class="block">
            <span class="label">Язык чека</span>
            <Select
              v-model="form.lang" :options="langOptions"
              option-label="label" option-value="value" fluid class="mt-1"
            />
          </label>
          <label class="col-span-2 block">
            <span class="label">Банковские реквизиты</span>
            <Textarea v-model="form.bank_details" rows="2" fluid class="mt-1" />
          </label>
        </div>
      </details>

      <label v-if="!legal" class="mt-6 block max-w-56">
        <span class="label">Язык чека</span>
        <Select
          v-model="form.lang" :options="langOptions"
          option-label="label" option-value="value" fluid class="mt-1"
        />
      </label>

      <div v-if="isDirector" class="mt-6 grid grid-cols-2 gap-5 border-t border-rule pt-5">
        <label class="block">
          <span class="label">Оборот до системы</span>
          <InputText
            class="num mt-1" inputmode="numeric" placeholder="0" fluid
            :model-value="form.start_amount"
            @update:model-value="form.start_amount = maskMoney(String($event ?? ''))"
          />
          <span class="mt-1 block text-xs text-ink45">Идёт в накопление клиента.</span>
        </label>
        <label class="block">
          <span class="label">Индивидуальная скидка, %</span>
          <InputText
            class="num mt-1" inputmode="numeric" placeholder="1" fluid
            :model-value="form.manual_discount"
            @update:model-value="form.manual_discount = maskPercent(String($event ?? ''))"
          />
          <span class="mt-1 block text-xs text-ink45">Пусто — обычный 1%.</span>
        </label>
      </div>

      <div v-if="!isNew" class="mt-5 flex items-center gap-2">
        <Checkbox v-model="form.active" input-id="client-active" binary />
        <label for="client-active" class="cursor-pointer text-sm">Клиент работает с нами</label>
      </div>

      <Message v-if="error" severity="error" variant="simple" size="small" class="mt-5">{{ error }}</Message>

      <div class="mt-6 flex gap-3">
        <Button
          type="submit" :loading="busy"
          :label="busy ? 'Сохраняем…' : isNew ? 'Создать клиента' : 'Сохранить'"
        />
        <Button label="Отмена" severity="secondary" outlined as="router-link" to="/clients" />
      </div>
    </form>
  </div>
</template>
