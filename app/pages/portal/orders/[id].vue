<script setup lang="ts">
import { money, date, num, percent } from '~~/shared/format'

definePageMeta({ layout: 'portal', title: 'page.order' })

const { t } = useI18n()

interface PortalItem {
  id: number
  name_snapshot: string
  unit: string
  qty: string
  price: string
  sum: string
  done: boolean
}

interface PortalOrder {
  id: number
  number: string
  created_at: string
  deadline: string
  status: number
  status_name: string
  milestone: number
  cancelled_at: string | null
  overdue: boolean
  comment: string | null
  discount_percent: number
  subtotal: string
  total: string
  paid: string
  due: string
  items_total: number
  items_done: number
  progress: string | null
  items: PortalItem[]
}

const route = useRoute()
const { data: order } = await useFetch<PortalOrder>(`/api/portal/orders/${route.params.id}`)
</script>

<template>
  <div v-if="order">
    <div class="label mb-1">
      <NuxtLink to="/portal" class="hover:text-ink">{{ t('portal.myOrders') }}</NuxtLink>
    </div>
    <div class="flex flex-wrap items-baseline gap-x-4 gap-y-2">
      <h1 class="num !text-left text-2xl font-medium">{{ order.number }}</h1>
      <Tag :value="t('status.' + order.status)" severity="secondary" />
      <Tag v-if="order.cancelled_at" :value="t('order.cancelledBadge')" severity="danger" />
      <span
        class="num ml-auto text-sm"
        :style="order.overdue ? { color: 'var(--color-flag)' } : undefined"
      >{{ t('portal.readyBy', { date: date(order.deadline) }) }}</span>
    </div>

    <OrderStage :milestone="order.milestone" :code="order.status" large class="mt-5" />

    <!-- Реструктура: те же три цифры, что и в карточке заказа у сотрудника —
         плитками, а не только в разборе платежей внизу страницы. -->
    <div class="tiles mt-5">
      <StatTile icon="money" :label="t('common.contractTotal')" :value="money(order.total)" />
      <StatTile icon="check" :label="t('portal.paidLabel')" :value="money(order.paid)" />
      <StatTile icon="money" :label="t('client.dueColumn')" :value="money(order.due)" :alarm="Number(order.due) > 0" />
    </div>

    <Card v-if="order.items_total" class="p-card-plain mt-5">
      <template #content>
        <div class="flex items-baseline justify-between">
          <span class="label">{{ t('portal.doneCountLabel') }}</span>
          <span class="num text-sm">{{ t('order.doneOfTotal', { done: order.items_done, total: order.items_total }) }}</span>
        </div>
        <ProgressBar
          :value="Math.round(Number(order.progress ?? 0) * 100)"
          :show-value="false" class="mt-2" style="height: 6px"
        />
      </template>
    </Card>

    <h2 class="mb-3 mt-8 text-lg font-medium">{{ t('order.tabItems') }}</h2>
    <DataTable :value="order.items" data-key="id">
      <template #empty>
        <span class="text-ink70">{{ t('portal.itemsEmpty') }}</span>
      </template>
      <Column :header="t('order.serviceColumn')">
        <template #body="{ data }">
          <span :class="data.done ? 'text-ink45 line-through' : ''">{{ data.name_snapshot }}</span>
        </template>
      </Column>
      <Column :header="t('summary.qty')" style="width: 110px">
        <template #body="{ data }">
          <span class="num block">{{ num(Number(data.qty)) }} {{ data.unit }}</span>
        </template>
      </Column>
      <Column :header="t('order.priceColumn')" style="width: 140px">
        <template #body="{ data }"><span class="num block">{{ money(data.price) }}</span></template>
      </Column>
      <Column :header="t('finance.amount')" style="width: 150px">
        <template #body="{ data }">
          <span class="num block font-medium">{{ money(data.sum) }}</span>
        </template>
      </Column>
    </DataTable>

    <div class="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_20rem]">
      <Card v-if="order.comment" class="p-card-plain">
        <template #content>
          <div class="label">{{ t('portal.orderCommentLabel') }}</div>
          <p class="mt-1.5 text-sm">{{ order.comment }}</p>
        </template>
      </Card>
      <div v-else />

      <Card class="p-card-plain">
        <template #content>
          <div class="flex items-baseline gap-3 py-1 text-sm">
            <span class="text-ink45">{{ t('order.subtotal') }}</span>
            <span class="num ml-auto">{{ money(order.subtotal) }}</span>
          </div>
          <div class="flex items-baseline gap-3 py-1 text-sm">
            <span class="text-ink45">{{ t('order.discountLine', { percent: percent(order.discount_percent) }) }}</span>
            <span class="num ml-auto" style="color: var(--color-spot)">
              −{{ money(Number(order.subtotal) - Number(order.total)) }}
            </span>
          </div>
          <div class="mt-1 flex items-baseline gap-3 border-t border-rule py-2 text-sm font-medium">
            <span>{{ t('common.payable') }}</span>
            <span class="num ml-auto">{{ money(order.total) }}</span>
          </div>
          <div class="flex items-baseline gap-3 py-1 text-sm">
            <span class="text-ink45">{{ t('portal.paidLabel') }}</span>
            <span class="num ml-auto">{{ money(order.paid) }}</span>
          </div>
          <div class="flex items-baseline gap-3 border-t border-rule py-2 text-sm font-medium">
            <span>{{ t('client.dueColumn') }}</span>
            <span
              class="num ml-auto"
              :style="Number(order.due) > 0 ? { color: 'var(--color-flag)' } : { color: 'var(--color-spot)' }"
            >{{ money(order.due) }}</span>
          </div>

          <Button
            as="a" :href="`/api/portal/orders/${order.id}/receipt.pdf`"
            :label="t('portal.downloadReceipt')" severity="secondary" outlined fluid class="mt-4"
          />
        </template>
      </Card>
    </div>
  </div>
</template>
