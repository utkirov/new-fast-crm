<script setup lang="ts">
import { type Client, type Order, CLIENT_TYPES, LANGS } from '~~/shared/types'
import { money, date, percent, toIsoDate, fromIsoDate } from '~~/shared/format'

definePageMeta({ title: 'page.client' })

const { t } = useI18n()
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
/** Есть ли у клиента доступ в кабинет — приходит из роута карточки. */
const portal = ref(false)

/** Физлицо и юрлицо различаются набором полей, а не отдельной сущностью. */
const legal = computed(() => form.type === 'legal')

// Select ждёт массив объектов, подписи — из словаря по коду.
const typeOptions = computed(() => CLIENT_TYPES.map(value => ({ value, label: t('clientType.' + value) })))
const langOptions = computed(() => LANGS.map(value => ({ value, label: t('lang.' + value) })))

if (!isNew.value) {
  const { data } = await useFetch<Client>(`/api/clients/${route.params.id}`)
  client.value = data.value ?? null
  const c = data.value as Record<string, any> | null
  if (c) {
    portal.value = !!c.portal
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

/**
 * Заказы клиента. Отдельного маршрута не нужно: список заказов давно умеет
 * фильтр по клиенту, к нему просто никто не обращался.
 */
const { data: orders } = isNew.value
  ? { data: ref<Order[]>([]) }
  : await useFetch<Order[]>('/api/orders', { query: { clientId: route.params.id } })

const error = ref('')
const busy = ref(false)

/**
 * Доступ клиента в кабинет. Выдаёт и отзывает только директор: логин —
 * телефон клиента, пароль директор передаёт ему сам. Самостоятельной
 * регистрации нет намеренно.
 */
const portalPassword = ref('')
const portalNote = ref('')
const portalBusy = ref(false)

async function portalAct(body: Record<string, unknown>) {
  portalNote.value = ''
  error.value = ''
  portalBusy.value = true
  try {
    const r = await $fetch<{ portal: boolean }>(`/api/clients/${route.params.id}/portal`, {
      method: 'POST', body,
    })
    portal.value = r.portal
    portalPassword.value = ''
    portalNote.value = r.portal ? t('client.portalSaved') : t('client.portalRevoked')
  } catch (e) {
    error.value = apiError(e)
  } finally {
    portalBusy.value = false
  }
}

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
      <NuxtLink to="/clients" class="hover:text-ink">{{ t('nav.clients') }}</NuxtLink>
    </div>
    <h1 class="mb-6 text-2xl font-medium">{{ isNew ? t('client.newTitle') : form.name }}</h1>

    <!-- Реструктура: сводка по клиенту была одной строкой цифр вперемешку
         с пояснением — теперь StatTile, как на всех остальных экранах. -->
    <div v-if="client" class="tiles mb-6">
      <StatTile icon="money" :label="t('clients.statAccumulated')" :value="money(client.accumulated)" />
      <StatTile
        icon="check" :label="t('client.bonusBalance')" :value="money(client.bonus_balance)"
        :hint="t('client.bonusExplain', { earned: money(client.bonus_earned), spent: money(client.bonus_spent) })"
      />
      <StatTile v-if="client.discount" icon="users" :label="t('common.discount')" :value="percent(client.discount)" />
    </div>

    <!-- Реструктура: одна длинная форма сверху вниз стала двумя колонками —
         кто это (слева) и служебное: скидка/доступ/статус (справа). Поля
         и обработчик те же, просто не идут одной колонкой на весь экран. -->
    <form class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]" @submit.prevent="save">
      <div class="p-card-plain p-6">
        <label class="mb-5 block max-w-56">
          <span class="label">{{ t('client.typeLabel') }}</span>
          <Select
            v-model="form.type" :options="typeOptions"
            option-label="label" option-value="value" fluid class="mt-1"
          />
        </label>

        <div class="grid grid-cols-2 gap-5">
          <label class="col-span-2 block">
            <span class="label">{{ legal ? t('client.companyName') : t('client.fullName') }}</span>
            <InputText
              v-model="form.name" required fluid class="mt-1"
              :placeholder="legal ? t('client.companyNamePlaceholder') : t('client.fullNamePlaceholder')"
            />
          </label>

          <template v-if="legal">
            <label class="block">
              <span class="label">{{ t('client.contactName') }}</span>
              <InputText v-model="form.contact_name" :placeholder="t('client.contactNamePlaceholder')" fluid class="mt-1" />
            </label>
            <label class="block">
              <span class="label">{{ t('client.contactRole') }}</span>
              <InputText v-model="form.contact_role" :placeholder="t('client.contactRolePlaceholder')" fluid class="mt-1" />
            </label>
          </template>

          <label class="block">
            <span class="label">{{ t('common.phone') }}</span>
            <InputText
              class="num !text-left mt-1" inputmode="tel" placeholder="+998 90 000-00-00" fluid
              :model-value="form.phone"
              @update:model-value="form.phone = maskPhone(String($event ?? ''))"
            />
          </label>

          <label class="block">
            <span class="label">{{ t('client.telegram') }}</span>
            <InputText
              class="mt-1" placeholder="@username" fluid
              :model-value="form.telegram"
              @update:model-value="form.telegram = maskTelegram(String($event ?? ''))"
            />
          </label>

          <label class="block">
            <span class="label">{{ t('client.referredBy') }}</span>
            <InputText v-model="form.referred_by" :placeholder="t('client.referredByPlaceholder')" fluid class="mt-1" />
          </label>

          <label class="block">
            <span class="label">{{ legal ? t('client.contactBirthday') : t('client.birthday') }}</span>
            <DatePicker v-model="form.birthday" date-format="dd.mm.yy" show-icon fluid class="mt-1" />
          </label>

          <label class="col-span-2 block">
            <span class="label">{{ t('common.note') }}</span>
            <Textarea
              v-model="form.note" rows="2" fluid class="mt-1"
              :placeholder="t('client.notePlaceholder')"
            />
          </label>
        </div>

        <!-- Реквизиты нужны под счета и ЭСФ, но в ежедневной работе не участвуют. -->
        <details v-if="legal" class="mt-6 border-t border-rule pt-5">
          <summary class="label cursor-pointer select-none">{{ t('client.billingDetails') }}</summary>
          <div class="mt-4 grid grid-cols-2 gap-5">
            <label class="block">
              <span class="label">{{ t('client.inn') }}</span>
              <InputText
                class="num !text-left mt-1" inputmode="numeric" :placeholder="t('client.innPlaceholder')" fluid
                :model-value="form.inn"
                @update:model-value="form.inn = maskInn(String($event ?? ''))"
              />
            </label>
            <label class="block">
              <span class="label">{{ t('client.receiptLang') }}</span>
              <Select
                v-model="form.lang" :options="langOptions"
                option-label="label" option-value="value" fluid class="mt-1"
              />
            </label>
            <label class="col-span-2 block">
              <span class="label">{{ t('client.bankDetails') }}</span>
              <Textarea v-model="form.bank_details" rows="2" fluid class="mt-1" />
            </label>
          </div>
        </details>

        <label v-if="!legal" class="mt-6 block max-w-56">
          <span class="label">{{ t('client.receiptLang') }}</span>
          <Select
            v-model="form.lang" :options="langOptions"
            option-label="label" option-value="value" fluid class="mt-1"
          />
        </label>

        <Transition name="form-error">
          <div v-if="error" class="mt-5">
            <Message severity="error" variant="simple" size="small">{{ error }}</Message>
          </div>
        </Transition>

        <div class="mt-6 flex gap-3">
          <Button
            type="submit" :loading="busy"
            :label="busy ? t('client.saving') : isNew ? t('client.create') : t('common.save')"
          />
          <Button :label="t('common.cancel')" severity="secondary" outlined as="router-link" to="/clients" />
        </div>
      </div>

      <div class="flex flex-col gap-5">
        <div v-if="isDirector" class="p-card-plain flex flex-col gap-5 p-5">
          <label class="block">
            <span class="label">{{ t('client.startAmount') }}</span>
            <InputText
              class="num mt-1" inputmode="numeric" placeholder="0" fluid
              :model-value="form.start_amount"
              @update:model-value="form.start_amount = maskMoney(String($event ?? ''))"
            />
            <span class="mt-1 block text-xs text-ink45">{{ t('client.startAmountHint') }}</span>
          </label>
          <label class="block">
            <span class="label">{{ t('client.manualDiscount') }}</span>
            <InputText
              class="num mt-1" inputmode="numeric" placeholder="1" fluid
              :model-value="form.manual_discount"
              @update:model-value="form.manual_discount = maskPercent(String($event ?? ''))"
            />
            <span class="mt-1 block text-xs text-ink45">{{ t('client.manualDiscountHint') }}</span>
          </label>
        </div>

        <div v-if="isDirector && !isNew" class="p-card-plain p-5">
          <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span class="label">{{ t('client.portalTitle') }}</span>
            <Tag v-if="portal" :value="t('client.portalGranted')" severity="success" />
            <Tag v-else :value="t('client.portalNotGranted')" severity="secondary" />
          </div>
          <p class="mt-1.5 text-xs text-ink45">
            {{ t('client.portalExplain') }}
          </p>
          <div class="mt-3 flex flex-col items-stretch gap-3">
            <label class="block">
              <span class="label">{{ portal ? t('client.newPassword') : t('client.password') }}</span>
              <Password
                :prompt-label="t('client.enterPassword')"
                v-model="portalPassword" :feedback="false" toggle-mask fluid class="mt-1"
                input-class="w-full" autocomplete="new-password"
              />
            </label>
            <Button
              :label="portal ? t('client.changePassword') : t('client.grantAccess')" severity="secondary" outlined
              :loading="portalBusy" :disabled="!portalPassword"
              @click="portalAct({ password: portalPassword })"
            />
            <Button
              v-if="portal" :label="t('client.revoke')" severity="danger" text :loading="portalBusy"
              @click="portalAct({ revoke: true })"
            />
          </div>
          <p v-if="portalNote" class="mt-2 text-xs" style="color: var(--color-spot)">{{ portalNote }}</p>
        </div>

        <div v-if="!isNew" class="p-card-plain flex items-center gap-2 p-5">
          <Checkbox v-model="form.active" input-id="client-active" binary />
          <label for="client-active" class="cursor-pointer text-sm">{{ t('client.activeLabel') }}</label>
        </div>
      </div>
    </form>

    <!-- Заказы клиента. Раньше карточка показывала только реквизиты, и чтобы
         увидеть, что человек у нас заказывал, приходилось идти в общий список
         и искать по имени. -->
    <section v-if="!isNew" class="mt-6">
      <div class="mb-3 flex items-end justify-between gap-4">
        <h2 class="text-lg font-medium">{{ t('client.ordersTitle') }}</h2>
        <Button
          :label="t('orders.create')" size="small" severity="secondary" outlined
          as="router-link" :to="`/orders/new?clientId=${route.params.id}`"
        />
      </div>

      <div class="p-card-plain overflow-hidden">
        <DataTable :value="orders ?? []" data-key="id" sort-field="deadline" :sort-order="-1" removable-sort>
          <template #empty>
            <span class="text-ink70">{{ t('client.noOrders') }}</span>
          </template>

          <Column field="number" :header="t('common.number')" sortable style="width: 160px">
            <template #body="{ data }">
              <NuxtLink
                :to="`/orders/${data.id}`"
                class="num !text-left font-medium underline decoration-rule underline-offset-4 hover:decoration-ink"
              >{{ data.number }}</NuxtLink>
            </template>
          </Column>

          <Column field="deadline" :header="t('common.deadline')" sortable style="width: 120px">
            <template #body="{ data }">
              <span class="num !text-left" :style="data.overdue ? { color: 'var(--color-flag)' } : undefined">
                {{ date(data.deadline) }}
              </span>
            </template>
          </Column>

          <Column field="status" :header="t('common.status')" sortable style="width: 190px">
            <template #body="{ data }">
              <OrderStage :milestone="data.milestone" :code="data.status" />
            </template>
          </Column>

          <Column field="total" :header="t('common.contractTotal')" sortable style="width: 160px">
            <template #body="{ data }"><span class="num block">{{ money(data.total) }}</span></template>
          </Column>

          <Column field="due" :header="t('client.dueColumn')" sortable style="width: 150px">
            <template #body="{ data }">
              <span class="num block" :style="Number(data.due) > 0 ? { color: 'var(--color-flag)' } : undefined">
                {{ money(data.due) }}
              </span>
            </template>
          </Column>
        </DataTable>
      </div>
    </section>
  </div>
</template>
