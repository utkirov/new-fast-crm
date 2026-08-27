<script setup lang="ts">
import type { Order, OrderStatus } from '~~/shared/types'
import { money, date } from '~~/shared/format'

/**
 * Доска заказов: колонка на статус, карточка на заказ.
 *
 * Тот же список и те же данные, что в таблице, — меняется только способ
 * двигать работу: не форма в карточке, а перетаскивание. Правила
 * (шаг на одну ступень, назад только директору) проверяет сервер;
 * здесь они повторены, чтобы объяснить отказ сразу, не гоняя запрос.
 */
const props = defineProps<{ orders: Order[], statuses: OrderStatus[] }>()
const emit = defineEmits<{ changed: [] }>()

const { user } = useUserSession()
const canMove = computed(() => user.value?.role === 'director' || user.value?.role === 'manager')
const canStepBack = computed(() => user.value?.role === 'director')

const dragged = ref<Order | null>(null)
const hover = ref<number | null>(null)
const busy = ref(false)
const note = ref('')
let timer: ReturnType<typeof setTimeout> | undefined

function say(text: string) {
  note.value = text
  clearTimeout(timer)
  timer = setTimeout(() => { note.value = '' }, 2600)
}
onUnmounted(() => clearTimeout(timer))

const inColumn = (code: number) => props.orders.filter(o => o.status === code)
const columnSum = (code: number) => inColumn(code).reduce((s, o) => s + Number(o.total), 0)
const stepOf = (code: number) => props.statuses.findIndex(s => s.code === code)

async function move(order: Order, to: number) {
  const target = stepOf(to)
  if (target < 0 || target === stepOf(order.status)) return

  const refusal = statusMoveError(
    props.statuses.map(s => s.code), order.status, to, canStepBack.value,
  )
  if (refusal) return say(refusal)

  busy.value = true
  try {
    await $fetch<{ ok: boolean }>(`/api/orders/${order.id}/status`, {
      method: 'PATCH', body: { status: to },
    })
    say(`${order.number} → ${props.statuses[target]!.name}`)
    emit('changed')
  } catch (e) {
    say(apiError(e))
  } finally {
    busy.value = false
  }
}

function drop(code: number) {
  const order = dragged.value
  dragged.value = null
  hover.value = null
  if (order && canMove.value) move(order, code)
}
</script>

<template>
  <div>
    <!-- Четыре колонки шире узкого окна. Пусть прокручивается доска,
         а не вся страница: горизонтальная прокрутка body ломает шапку. -->
    <div class="board-scroll">
      <div class="board">
      <Panel
        v-for="s in statuses"
        :key="s.code"
        class="board-col"
        :class="{ over: hover === s.code && dragged && canMove }"
        @dragover.prevent="hover = s.code"
        @drop.prevent="drop(s.code)"
      >
        <template #header>
          <div class="w-full">
            <div class="flex items-center gap-2">
              <OrderStage :milestone="s.milestone" :name="s.name" />
              <span class="num ml-auto text-sm text-ink45">{{ inColumn(s.code).length }}</span>
            </div>
            <div class="num !text-left mt-1 text-xs text-ink45">{{ money(columnSum(s.code)) }}</div>
          </div>
        </template>

        <div class="board-col-body">
          <article
            v-for="o in inColumn(s.code)"
            :key="o.id"
            class="board-card"
            :class="{ overdue: o.overdue, dragging: dragged?.id === o.id }"
            :draggable="canMove"
            @dragstart="dragged = o"
            @dragend="dragged = null; hover = null"
          >
            <NuxtLink
              :to="`/orders/${o.id}`"
              class="num !text-left text-sm font-medium underline decoration-rule underline-offset-4 hover:decoration-ink"
            >
              {{ o.number }}
            </NuxtLink>
            <div class="mt-0.5 text-sm text-ink70">{{ o.client_name }}</div>

            <div class="mt-2 flex items-baseline gap-2 text-xs">
              <span class="num !text-left" :style="o.overdue ? { color: 'var(--color-flag)' } : undefined">
                {{ date(o.deadline) }}
              </span>
              <span class="num ml-auto">{{ money(o.total) }}</span>
            </div>
            <div class="num mt-0.5 text-xs" :style="Number(o.due) > 0 ? { color: 'var(--color-flag)' } : { color: 'var(--color-ink45)' }">
              {{ Number(o.due) > 0 ? `остаток ${money(o.due)}` : 'оплачен' }}
            </div>

            <div v-if="canMove" class="board-move">
              <Button
                label="←" size="small" severity="secondary" outlined
                :disabled="busy || stepOf(o.status) === 0 || !canStepBack"
                v-tooltip.top="canStepBack ? 'Вернуть на шаг назад' : 'Вернуть на шаг назад может только директор'"
                @click="move(o, statuses[stepOf(o.status) - 1]!.code)"
              />
              <Button
                label="→" size="small" severity="secondary" outlined
                :disabled="busy || stepOf(o.status) === statuses.length - 1"
                v-tooltip.top="'Передвинуть на следующий этап'"
                @click="move(o, statuses[stepOf(o.status) + 1]!.code)"
              />
              <span class="label ml-auto">или перетащите</span>
            </div>
          </article>

          <p v-if="!inColumn(s.code).length" class="px-1 py-1 text-xs text-ink45">
            {{ canMove ? 'Пусто. Перетащите сюда карточку.' : 'Пусто.' }}
          </p>
        </div>
      </Panel>
      </div>
    </div>

    <Transition name="board-note">
      <Message
        v-if="note" severity="contrast" :closable="false"
        class="mx-auto mt-4 w-fit"
      >{{ note }}</Message>
    </Transition>
  </div>
</template>
