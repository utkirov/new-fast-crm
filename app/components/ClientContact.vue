<script setup lang="ts">
import type { Order } from '~~/shared/types'

/**
 * Клиент в сведениях заказа: имя открывает окно с контактами.
 *
 * Раньше это была ссылка на карточку клиента — а спрашивают почти всегда одно:
 * куда звонить. Уходить ради телефона на другую страницу и возвращаться назад
 * дороже, чем показать его здесь. Ссылка на карточку из окна никуда не делась.
 */
const props = defineProps<{ order: Order }>()
const open = ref(false)

const legal = computed(() => props.order.client_type === 'legal')

/** tel: понимает только цифры — маска ставит пробелы и дефисы. */
const telHref = computed(() => {
  const d = String(props.order.client_phone ?? '').replace(/\D/g, '')
  return d ? `tel:+${d}` : null
})

/** В базе телеграм лежит как @username, в ссылке собака лишняя. */
const tgHref = computed(() => {
  const u = String(props.order.client_telegram ?? '').replace(/^@/, '').trim()
  return u ? `https://t.me/${u}` : null
})
</script>

<template>
  <div>
    <button
      type="button"
      class="text-left underline decoration-rule underline-offset-4 transition-colors hover:decoration-ink"
      @click="open = true"
    >{{ order.client_name }}</button>

    <Dialog v-model:visible="open" modal header="Клиент" style="width: 27rem">
      <div class="text-lg font-medium">{{ order.client_name }}</div>
      <div class="mt-1 text-sm text-ink45">
        {{ legal ? 'Юридическое лицо' : 'Физическое лицо' }}
      </div>

      <div v-if="legal && order.client_contact_name" class="mt-4">
        <div class="label">Ответственное лицо</div>
        <div class="mt-1">
          {{ order.client_contact_name }}<span v-if="order.client_contact_role" class="text-ink45">
            · {{ order.client_contact_role }}</span>
        </div>
      </div>

      <div class="mt-4">
        <div class="label">Телефон</div>
        <div class="num !text-left mt-1 text-lg">{{ order.client_phone || 'не указан' }}</div>
      </div>

      <div v-if="order.client_telegram" class="mt-4">
        <div class="label">Телеграм</div>
        <div class="mt-1">{{ order.client_telegram }}</div>
      </div>

      <div class="mt-6 flex flex-wrap gap-2">
        <Button
          v-if="telHref" as="a" :href="telHref" label="Позвонить"
        >
          <template #icon>
            <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor"
                 stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
              <path d="M6.2 3.5H4a1.5 1.5 0 0 0-1.5 1.6c.3 4.3 2.2 8 5.4 10.4a12 12 0 0 0 5 2.4A1.5 1.5 0 0 0 14.6 16v-2.2a1.2 1.2 0 0 0-1-1.2l-1.8-.3a1.2 1.2 0 0 0-1.1.4l-.6.7a9.5 9.5 0 0 1-4-4l.7-.6a1.2 1.2 0 0 0 .4-1.1l-.3-1.8a1.2 1.2 0 0 0-1.2-1Z" />
            </svg>
          </template>
        </Button>
        <Button
          v-if="tgHref" as="a" :href="tgHref" target="_blank" rel="noopener"
          label="Написать в телеграм" severity="secondary" outlined
        >
          <template #icon>
            <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor"
                 stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
              <path d="m17.5 3.2-15 5.6 4 1.6 1.4 4.6 2.3-2.8 4.1 3 3.2-12Z" />
              <path d="m6.5 10.4 8.4-5.3-6.4 6.8" />
            </svg>
          </template>
        </Button>
      </div>

      <p v-if="!telHref && !tgHref" class="mt-6 text-sm text-ink70">
        У клиента не записан ни телефон, ни телеграм. Добавьте их в карточке —
        тогда звонить и писать можно будет отсюда.
      </p>

      <template #footer>
        <Button
          as="router-link" :to="`/clients/${order.client_id}`"
          label="Открыть карточку клиента" severity="secondary" text
        />
        <Button label="Закрыть" severity="secondary" outlined @click="open = false" />
      </template>
    </Dialog>
  </div>
</template>
