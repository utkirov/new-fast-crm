<script setup lang="ts">
import type { ReferralRow } from '~~/shared/types'
import { money, num } from '~~/shared/format'

const { t } = useI18n()
const { data } = await useFetch<{ rows: ReferralRow[] }>('/api/reports/referrals')

const total = computed(() => (data.value?.rows ?? []).reduce((acc, r) => ({
  clients: acc.clients + Number(r.clients_count),
  accumulated: acc.accumulated + Number(r.accumulated),
}), { clients: 0, accumulated: 0 }))
</script>

<template>
  <div>
    <p class="mb-4 max-w-prose text-sm text-ink70">
      {{ t('summary.referralsIntro') }}
    </p>

    <DataTable :value="data?.rows ?? []" data-key="source" sort-field="accumulated" :sort-order="-1" removable-sort>
      <template #empty>
        <span class="text-ink70">{{ t('summary.referralsEmpty') }}</span>
      </template>
      <Column field="source" :header="t('summary.referralSource')" sortable>
        <template #body="{ data: r }">{{ r.source ?? t('summary.noReferralSource') }}</template>
      </Column>
      <Column field="clients_count" :header="t('clients.statCount')" sortable style="width: 140px">
        <template #body="{ data: r }"><span class="num block">{{ num(r.clients_count) }}</span></template>
      </Column>
      <Column field="accumulated" :header="t('clients.accumulated')" sortable style="width: 190px">
        <template #body="{ data: r }"><span class="num block">{{ money(r.accumulated) }}</span></template>
      </Column>
      <ColumnGroup type="footer" v-if="data?.rows.length">
        <Row>
          <Column :footer="t('summary.total')" />
          <Column :footer="num(total.clients)" footer-class="num" />
          <Column :footer="money(total.accumulated)" footer-class="num" />
        </Row>
      </ColumnGroup>
    </DataTable>
  </div>
</template>
