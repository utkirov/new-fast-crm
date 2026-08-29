import { requireRole } from '../../../utils/auth'
import { useDb } from '../../../db/client'
import { int, pick, textOrNull, isoDateOrNull, id as parseId } from '../../../utils/validate'
import { audit } from '../../../utils/audit'
import { sendInBackground } from '../../../utils/telegram'
import { paymentMessage } from '../../../notify/messages'
import { money } from '../../../../shared/format'
import { PAYMENT_KINDS, PAYMENT_METHODS } from '../../../../shared/types'

/**
 * Оплата всегда положительная: возвратов в текущем скоупе нет.
 * Дата по умолчанию — app_today(), то есть ташкентская, а не UTC.
 *
 * Тип оплаты не приходит с клиента: первая по заказу — аванс, дальше просто
 * оплата. Так решает сервер, потому что «аванс» — это факт очерёдности,
 * а не мнение того, кто вносит.
 */
export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'director', 'finance')
  const orderId = parseId(getRouterParam(event, 'id'), 'Заказ')
  const body = await readBody(event)
  const db = await useDb()

  const amount = int(body?.amount, 'Сумма', { min: 1 })
  const method = pick(body?.method, 'Способ', ['cash', 'transfer', 'card'] as const)
  const note = textOrNull(body?.note, 'Комментарий', { max: 500 })

  const paid = (await db.query<{ n: number }>(
    'select count(*)::int n from payments where order_id = $1', [orderId],
  )).rows[0]!.n
  const kind = paid === 0 ? 'prepay' : 'postpay'
  // Дату разбираем сами: мусор в $2::date отвечал бы пятисоткой со стектрейсом
  // Postgres вместо понятного «нужна дата».
  const date = isoDateOrNull(body?.date, 'Дата оплаты')

  const { rows } = await db.query<{ id: string }>(
    `insert into payments (order_id, date, amount, kind, method, note, created_by)
     values ($1, coalesce($2::date, app_today()), $3, $4, $5, $6, $7) returning id`,
    [orderId, date, amount, kind, method, note, user.id],
  )
  const id = Number(rows[0]!.id)
  await audit(db, user, 'create', 'payment', id,
    `Оплата ${money(amount)} по заказу ${orderId}: ${PAYMENT_KINDS[kind]}, ${PAYMENT_METHODS[method]}`, orderId)

  const message = await paymentMessage(db, id)
  if (message) sendInBackground(message)

  return { id }
})
