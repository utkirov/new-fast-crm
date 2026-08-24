<script setup lang="ts">
import type { DiscountTier } from '~~/shared/types'
import { money, percent } from '~~/shared/format'

const { data: tiers, refresh } = await useFetch<DiscountTier[]>('/api/discount-tiers')
const fresh = reactive({ min_amount: '', percent: '' })
const error = ref('')
const busy = ref(false)

async function act(fn: () => Promise<unknown>) {
  error.value = ''
  busy.value = true
  try {
    await fn()
    await refresh()
  } catch (e) {
    error.value = apiError(e)
  } finally {
    busy.value = false
  }
}

const add = () => act(async () => {
  await $fetch<{ id: number }>('/api/discount-tiers', { method: 'POST', body: { ...fresh } })
  Object.assign(fresh, { min_amount: '', percent: '' })
})

const save = (t: DiscountTier) => act(() =>
  $fetch<{ ok: boolean }>(`/api/discount-tiers/${t.id}`, {
    method: 'PATCH', body: { min_amount: t.min_amount, percent: t.percent },
  }))

const remove = (t: DiscountTier) => act(() =>
  $fetch<{ ok: boolean }>(`/api/discount-tiers/${t.id}`, { method: 'DELETE' }))
</script>

<template>
  <div class="max-w-3xl">
    <p class="mb-6 max-w-prose text-sm text-ink70">
      Клиент получает процент того уровня, порог которого он перешагнул накоплением.
      Накопление — это стартовый оборот плюс все фактические оплаты за всё время.
      Индивидуальная скидка в карточке клиента перебивает уровень.
    </p>
    <p class="mb-6 max-w-prose text-sm text-ink70">
      Изменения действуют только на новые заказы. В уже созданных скидка заморожена
      при создании, и пересчитать её нельзя — так закрытые документы не разъезжаются.
    </p>

    <table class="tbl">
      <thead>
        <tr>
          <th class="num" style="width: 240px">Порог накопления</th>
          <th class="num" style="width: 140px">Скидка, %</th>
          <th style="width: 200px" />
        </tr>
      </thead>
      <tbody>
        <tr v-for="t in tiers" :key="t.id">
          <td><input v-model="t.min_amount" class="input num" inputmode="numeric"></td>
          <td><input v-model="t.percent" class="input num" inputmode="numeric"></td>
          <td>
            <div class="flex gap-2">
              <button class="btn-ghost !px-3 !py-1.5" :disabled="busy" @click="save(t)">Сохранить</button>
              <button class="btn-ghost !px-3 !py-1.5" :disabled="busy" @click="remove(t)">Убрать</button>
            </div>
          </td>
        </tr>
        <tr v-if="!tiers?.length">
          <td colspan="3" class="text-ink70">
            Уровней нет — значит, скидка у всех 0%. Добавьте хотя бы уровень с порогом 0.
          </td>
        </tr>
      </tbody>
    </table>

    <p v-if="error" class="mt-4 text-sm text-flag">{{ error }}</p>

    <form class="sheet mt-8 border border-rule p-5" @submit.prevent="add">
      <div class="label mb-3">Новый уровень</div>
      <div class="flex items-end gap-3">
        <label style="width: 240px">
          <span class="label">Порог накопления</span>
          <input v-model="fresh.min_amount" class="input num mt-1" inputmode="numeric" required>
        </label>
        <label style="width: 140px">
          <span class="label">Скидка, %</span>
          <input v-model="fresh.percent" class="input num mt-1" inputmode="numeric" required>
        </label>
        <button type="submit" class="btn" :disabled="busy">Добавить уровень</button>
      </div>
      <p v-if="fresh.min_amount && fresh.percent" class="mt-3 text-sm text-ink70">
        Клиенты с накоплением от {{ money(fresh.min_amount) }} будут получать
        {{ percent(Number(fresh.percent)) }} в новых заказах.
      </p>
    </form>
  </div>
</template>
