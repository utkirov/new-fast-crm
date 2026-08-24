import { requireRole } from '../../../utils/auth'
import { useDb } from '../../../db/client'
import { int, pick, id as parseId } from '../../../utils/validate'

/**
 * Оплата всегда положительная: возвратов в текущем скоупе нет.
 * Дата по умолчанию — app_today(), то есть ташкентская, а не UTC.
 */
export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'director', 'finance')
  const orderId = parseId(getRouterParam(event, 'id'), 'Заказ')
  const body = await readBody(event)
  const db = await useDb()

  const { rows } = await db.query<{ id: string }>(
    `insert into payments (order_id, date, amount, kind, method, created_by)
     values ($1, coalesce($2::date, app_today()), $3, $4, $5, $6) returning id`,
    [
      orderId,
      String(body?.date ?? '').trim() || null,
      int(body?.amount, 'Сумма', { min: 1 }),
      pick(body?.kind, 'Тип оплаты', ['prepay', 'postpay'] as const),
      pick(body?.method, 'Способ', ['cash', 'transfer', 'card'] as const),
      user.id,
    ],
  )
  return { id: Number(rows[0]!.id) }
})
