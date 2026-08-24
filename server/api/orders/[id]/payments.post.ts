import { requireRole } from '../../../utils/auth'
import { useDb } from '../../../db/client'
import { int, pick, id as parseId } from '../../../utils/validate'
import { audit } from '../../../utils/audit'
import { sendInBackground } from '../../../utils/telegram'
import { paymentMessage } from '../../../notify/messages'
import { money } from '../../../../shared/format'
import { PAYMENT_KINDS, PAYMENT_METHODS } from '../../../../shared/types'

/**
 * Оплата всегда положительная: возвратов в текущем скоупе нет.
 * Дата по умолчанию — app_today(), то есть ташкентская, а не UTC.
 */
export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'director', 'finance')
  const orderId = parseId(getRouterParam(event, 'id'), 'Заказ')
  const body = await readBody(event)
  const db = await useDb()

  const amount = int(body?.amount, 'Сумма', { min: 1 })
  const kind = pick(body?.kind, 'Тип оплаты', ['prepay', 'postpay'] as const)
  const method = pick(body?.method, 'Способ', ['cash', 'transfer', 'card'] as const)

  const { rows } = await db.query<{ id: string }>(
    `insert into payments (order_id, date, amount, kind, method, created_by)
     values ($1, coalesce($2::date, app_today()), $3, $4, $5, $6) returning id`,
    [orderId, String(body?.date ?? '').trim() || null, amount, kind, method, user.id],
  )
  const id = Number(rows[0]!.id)
  await audit(db, user, 'create', 'payment', id,
    `Оплата ${money(amount)} по заказу ${orderId}: ${PAYMENT_KINDS[kind]}, ${PAYMENT_METHODS[method]}`)

  const message = await paymentMessage(db, id)
  if (message) sendInBackground(message)

  return { id }
})
