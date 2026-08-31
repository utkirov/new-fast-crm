<script setup lang="ts">
import type { AuditEntry } from '~~/shared/types'
import { dateTime } from '~~/shared/format'

/**
 * Журнал одного заказа: кто и что делал. Лента, а не таблица, — записей
 * тут единицы-десятки за весь заказ, а не сотни за всю систему, как на
 * общем «Журнале» в настройках. Финансовую часть (расходы) сервер уже
 * вырезал по роли — здесь дополнительных проверок нет.
 */
const { t } = useI18n()
const props = defineProps<{ orderId: number }>()
const { data: entries, error } = await useFetch<AuditEntry[]>(`/api/orders/${props.orderId}/audit`)
</script>

<template>
  <div>
    <p v-if="!error" class="mb-4 max-w-prose text-sm text-ink70">
      {{ t('order.auditIntro') }}
    </p>
    <p v-else class="text-sm text-ink70">{{ t('order.auditUnavailable') }}</p>

    <ol v-if="entries?.length" class="flex flex-col gap-3">
      <li v-for="e in entries" :key="e.id" class="flex gap-3 border-b border-rule pb-3 last:border-0">
        <Tag :value="t('auditAction.' + e.action)" severity="secondary" class="mt-0.5 shrink-0" />
        <div class="min-w-0">
          <p class="text-sm">{{ e.summary }}</p>
          <p class="mt-0.5 text-xs text-ink45">{{ e.user_name }} · <span class="num">{{ dateTime(e.at) }}</span></p>
        </div>
      </li>
    </ol>
    <p v-else-if="!error" class="text-sm text-ink70">
      {{ t('order.auditEmpty') }}
    </p>
  </div>
</template>
