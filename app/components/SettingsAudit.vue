<script setup lang="ts">
import type { AuditEntry } from '~~/shared/types'
import { dateTime } from '~~/shared/format'

const { t } = useI18n()
const { data: entries } = await useFetch<AuditEntry[]>('/api/audit')
</script>

<template>
  <div class="max-w-5xl">
    <p class="mb-6 max-w-prose text-sm text-ink70">
      {{ t('settings.auditIntro') }}
    </p>

    <DataTable :value="entries ?? []" data-key="id" sort-field="at" :sort-order="-1" removable-sort>
      <template #empty>
        <span class="text-ink70">{{ t('settings.auditEmpty') }}</span>
      </template>
      <Column field="at" :header="t('settings.when')" sortable style="width: 180px">
        <template #body="{ data }">
          <span class="num !text-left">{{ dateTime(data.at) }}</span>
        </template>
      </Column>
      <Column field="user_name" :header="t('settings.who')" sortable style="width: 200px" />
      <Column field="entity" :header="t('settings.what')" sortable style="width: 190px">
        <template #body="{ data }">
          <span class="text-ink70">{{ t('auditEntity.' + data.entity) }}</span>
          <Tag :value="t('auditAction.' + (data as AuditEntry).action)" severity="secondary" class="ml-2" />
        </template>
      </Column>
      <Column field="summary" :header="t('settings.action')" />
    </DataTable>
  </div>
</template>
