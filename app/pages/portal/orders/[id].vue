<script setup lang="ts">
import { money, date, num, percent } from '~~/shared/format'

definePageMeta({ layout: 'portal', title: 'Заказ' })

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
  status_name: string
  milestone: number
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
      <NuxtLink to="/portal" class="hover:text-ink">Мои заказы</NuxtLink>
    </div>
    <div class="flex flex-wrap items-baseline gap-x-4 gap-y-2">
      <h1 class="num !text-left text-2xl font-medium">{{ order.number }}</h1>
      <Tag :value="order.status_name" severity="secondary" />
      <span
        class="num ml-auto text-sm"
        :style="order.overdue ? { color: 'var(--color-flag)' } : undefined"
      >Готовность к {{ date(order.deadline) }}</span>
    </div>

    <OrderStage :milestone="order.milestone" :name="order.status_name" large class="mt-5" />

    <Card v-if="order.items_total" class="p-card-plain mt-5">
      <template #content>
        <div class="flex items-baseline justify-between">
          <span class="label">Сделано позиций</span>
          <span class="num text-sm">{{ order.items_done }} из {{ order.items_total }}</span>
        </div>
        <ProgressBar
          :value="Math.round(Number(order.progress ?? 0) * 100)"
          :show-value="false" class="mt-2" style="height: 6px"
        />
      </template>
    </Card>

    <h2 class="mb-3 mt-8 text-lg font-medium">Состав</h2>
    <DataTable :value="order.items" data-key="id">
      <template #empty>
        <span class="text-ink70">Состав ещё не заполнен — менеджер добавит позиции.</span>
      </template>
      <Column header="Услуга">
        <template #body="{ data }">
          <span :class="data.done ? 'text-ink45 line-through' : ''">{{ data.name_snapshot }}</span>
        </template>
      </Column>
      <Column header="Кол-во" style="width: 110px">
        <template #body="{ data }">
          <span class="num block">{{ num(Number(data.qty)) }} {{ data.unit }}</span>
        </template>
      </Column>
      <Column header="Цена" style="width: 140px">
        <template #body="{ data }"><span class="num block">{{ money(data.price) }}</span></template>
      </Column>
      <Column header="Сумма" style="width: 150px">
        <template #body="{ data }">
          <span class="num block font-medium">{{ money(data.sum) }}</span>
        </template>
      </Column>
    </DataTable>

    <div class="mt-6 grid gap-4 sm:grid-cols-[minmax(0,1fr)_20rem]">
      <Card v-if="order.comment" class="p-card-plain">
        <template #content>
          <div class="label">Комментарий к заказу</div>
          <p class="mt-1.5 text-sm">{{ order.comment }}</p>
        </template>
      </Card>
      <div v-else />

      <Card class="p-card-plain">
        <template #content>
          <div class="flex items-baseline gap-3 py-1 text-sm">
            <span class="text-ink45">Сумма позиций</span>
            <span class="num ml-auto">{{ money(order.subtotal) }}</span>
          </div>
          <div class="flex items-baseline gap-3 py-1 text-sm">
            <span class="text-ink45">Скидка {{ percent(order.discount_percent) }}</span>
            <span class="num ml-auto" style="color: var(--color-spot)">
              −{{ money(Number(order.subtotal) - Number(order.total)) }}
            </span>
          </div>
          <div class="mt-1 flex items-baseline gap-3 border-t border-rule py-2 text-sm font-medium">
            <span>К оплате</span>
            <span class="num ml-auto">{{ money(order.total) }}</span>
          </div>
          <div class="flex items-baseline gap-3 py-1 text-sm">
            <span class="text-ink45">Внесено</span>
            <span class="num ml-auto">{{ money(order.paid) }}</span>
          </div>
          <div class="flex items-baseline gap-3 border-t border-rule py-2 text-sm font-medium">
            <span>Остаток</span>
            <span
              class="num ml-auto"
              :style="Number(order.due) > 0 ? { color: 'var(--color-flag)' } : { color: 'var(--color-spot)' }"
            >{{ money(order.due) }}</span>
          </div>

          <Button
            as="a" :href="`/api/portal/orders/${order.id}/receipt.pdf`"
            label="Скачать чек" severity="secondary" outlined fluid class="mt-4"
          />
        </template>
      </Card>
    </div>
  </div>
</template>
