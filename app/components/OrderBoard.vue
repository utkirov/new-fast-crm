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
 *
 * Выданные заказы на доску не попадают: доска показывает то, что в работе,
 * а законченное копится месяцами и оттеснило бы живое за край экрана.
 * Последний статус получают кнопкой «Выдать» — перетаскивать некуда.
 */
const { t } = useI18n()
const props = defineProps<{ orders: Order[], statuses: OrderStatus[] }>()
const emit = defineEmits<{ changed: [] }>()

const { user } = useUserSession()
const canMove = computed(() => user.value?.role === 'director' || user.value?.role === 'manager')
const canStepBack = computed(() => user.value?.role === 'director')

/** Колонки — только незакрытые статусы. Полный список нужен правилу переноса. */
const columns = computed(() => props.statuses.filter(s => !s.is_final))
const final = computed(() => props.statuses.find(s => s.is_final) ?? null)
const lastColumn = computed(() => columns.value.at(-1)?.code ?? null)
// !o.cancelled_at на всякий случай: страница уже не запрашивает отменённые
// по умолчанию, но доска не должна показать их, даже если получит.
const onBoard = computed(() =>
  props.orders.filter(o => !o.cancelled_at && columns.value.some(s => s.code === o.status)))

const dragged = ref<Order | null>(null)
const hover = ref<number | null>(null)
const busy = ref(false)
const note = ref('')
/**
 * Куда вернуть последний перенос. Перетаскивание — движение без порога:
 * карточку легко уронить не в ту колонку, а отменить это было нечем.
 *
 * Только директору: шаг назад разрешён его роли, и предлагать менеджеру
 * кнопку, которая ответит 403, значит врать. Для него перенос вперёд
 * необратим — так задумано.
 */
const undo = ref<{ order: Order, to: number } | null>(null)
let timer: ReturnType<typeof setTimeout> | undefined

function say(text: string, back: { order: Order, to: number } | null = null) {
  note.value = text
  undo.value = canStepBack.value ? back : null
  clearTimeout(timer)
  // С кнопкой отмены сообщение держится дольше: его надо успеть прочитать
  // и нажать, а не только увидеть.
  timer = setTimeout(() => { note.value = ''; undo.value = null }, back ? 6000 : 2600)
}
onUnmounted(() => clearTimeout(timer))

const inColumn = (code: number) => onBoard.value.filter(o => o.status === code)
const columnSum = (code: number) => inColumn(code).reduce((s, o) => s + Number(o.total), 0)
const stepOf = (code: number) => props.statuses.findIndex(s => s.code === code)

async function move(order: Order, to: number, offerUndo = true) {
  const target = stepOf(to)
  const from = order.status
  if (target < 0 || target === stepOf(from)) return

  const refusal = statusMoveError(
    props.statuses.map(s => s.code), from, to, canStepBack.value,
  )
  if (refusal) return say(t('order.moveError.' + refusal))

  busy.value = true
  try {
    await $fetch<{ ok: boolean }>(`/api/orders/${order.id}/status`, {
      method: 'PATCH', body: { status: to },
    })
    say(
      `${order.number} → ${t('status.' + props.statuses[target]!.code)}`,
      offerUndo ? { order: { ...order, status: to }, to: from } : null,
    )
    emit('changed')
  } catch (e) {
    say(apiError(e))
  } finally {
    busy.value = false
  }
}

/** Отмена — такой же перенос, только назад и без предложения отменить отмену. */
function undoMove() {
  const back = undo.value
  if (!back) return
  undo.value = null
  move(back.order, back.to, false)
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
    <!-- Колонки шире узкого окна. Пусть прокручивается доска, а не вся
         страница: горизонтальная прокрутка body ломает шапку. На телефоне
         колонки встают друг под друга — три полосы по 240px там не читаются. -->
    <div class="board-scroll">
      <div class="board">
        <Panel
          v-for="s in columns"
          :key="s.code"
          class="board-col"
          :class="{ over: hover === s.code && dragged && canMove }"
          @dragover.prevent="hover = s.code"
          @drop.prevent="drop(s.code)"
        >
          <template #header>
            <!-- Реструктура: счётчик и сумма были на своей строке под
                 шкалой — теперь всё в одну, шкала слева, деньги и счётчик
                 справа. Те же три числа, просто без лишней строки. -->
            <div class="flex w-full items-center gap-2">
              <OrderStage :milestone="s.milestone" :code="s.code" />
              <span class="num ml-auto text-xs text-ink45">{{ money(columnSum(s.code)) }}</span>
              <span
                class="num grid h-5 min-w-5 place-items-center rounded-full px-1 text-xs"
                style="background: var(--color-sage); color: var(--color-ink70)"
              >{{ inColumn(s.code).length }}</span>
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
              <!-- Реструктура: имя клиента — то, что ищут взглядом первым,
                   поднято в крупную строку; номер заказа теперь подпись
                   под ним, а не наоборот. Оба поля те же, что и раньше. -->
              <div class="truncate text-sm font-medium">{{ o.client_name }}</div>
              <NuxtLink
                :to="`/orders/${o.id}`"
                class="num !text-left text-xs text-ink45 underline decoration-rule underline-offset-4 hover:decoration-ink"
              >
                {{ o.number }}
              </NuxtLink>

              <div class="mt-2 flex items-baseline gap-2 text-xs">
                <span class="num !text-left" :style="o.overdue ? { color: 'var(--color-flag)' } : undefined">
                  {{ date(o.deadline) }}
                </span>
                <span class="num ml-auto">{{ money(o.total) }}</span>
              </div>
              <div class="num mt-0.5 text-xs" :style="Number(o.due) > 0 ? { color: 'var(--color-flag)' } : { color: 'var(--color-ink45)' }">
                {{ Number(o.due) > 0 ? t('order.boardDue', { amount: money(o.due) }) : t('order.boardPaid') }}
              </div>

              <!-- Готовность по чек-листу: «в работе» ничего не говорит о том,
                   сколько позиций из семи уже сделано. -->
              <div v-if="Number(o.items_total) > 0" class="mt-2.5">
                <div class="flex items-baseline justify-between text-xs text-ink45">
                  <span>{{ t('order.doneHeader') }}</span>
                  <span class="num">{{ t('order.doneOfTotal', { done: o.items_done, total: o.items_total }) }}</span>
                </div>
                <ProgressBar
                  :value="Math.round(Number(o.progress ?? 0) * 100)"
                  :show-value="false" class="mt-1" style="height: 4px"
                />
              </div>

              <div v-if="canMove" class="board-move">
                <Button
                  label="←" size="small" severity="secondary" outlined
                  :disabled="busy || stepOf(o.status) === 0 || !canStepBack"
                  :aria-label="canStepBack ? t('order.stepBack') : t('order.stepBackDirectorOnly')"
                  v-tooltip.top="canStepBack ? t('order.stepBack') : t('order.stepBackDirectorOnly')"
                  @click="move(o, statuses[stepOf(o.status) - 1]!.code)"
                />
                <Button
                  v-if="o.status !== lastColumn"
                  label="→" :aria-label="t('order.stepForward')" size="small" severity="secondary" outlined
                  :disabled="busy"
                  v-tooltip.top="t('order.stepForward')"
                  @click="move(o, statuses[stepOf(o.status) + 1]!.code)"
                />
                <Button
                  v-else-if="final"
                  :label="t('status.' + final.code)" size="small" :disabled="busy"
                  v-tooltip.top="t('order.finalStepTooltip')"
                  @click="move(o, final.code)"
                />
                <span class="label board-drag-hint ml-auto">{{ t('order.dragHint') }}</span>
              </div>
            </article>

            <p v-if="!inColumn(s.code).length" class="px-1 py-1 text-xs text-ink45">
              {{ canMove ? t('order.emptyColumnDraggable') : t('order.emptyColumn') }}
            </p>
          </div>
        </Panel>
      </div>
    </div>

    <Transition name="board-note">
      <Message
        v-if="note" severity="contrast" :closable="false"
        class="mx-auto mt-4 w-fit"
      >
        <span class="flex items-center gap-3">
          {{ note }}
          <button
            v-if="undo" type="button" class="board-undo" :disabled="busy"
            @click="undoMove"
          >{{ t('order.undoButton') }}</button>
        </span>
      </Message>
    </Transition>
  </div>
</template>
