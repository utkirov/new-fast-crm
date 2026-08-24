import { requireRole } from '../../../utils/auth'
import { useDb } from '../../../db/client'
import { int, text, textOrNull, id as parseId } from '../../../utils/validate'

/** Расход привязан к заказу: общехозяйственных расходов в системе нет. */
export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'director', 'finance')
  const orderId = parseId(getRouterParam(event, 'id'), 'Заказ')
  const body = await readBody(event)
  const db = await useDb()

  const { rows } = await db.query<{ id: string }>(
    `insert into expenses (order_id, date, category, amount, note, created_by)
     values ($1, coalesce($2::date, app_today()), $3, $4, $5, $6) returning id`,
    [
      orderId,
      String(body?.date ?? '').trim() || null,
      text(body?.category, 'Категория', { max: 32 }),
      int(body?.amount, 'Сумма', { min: 1 }),
      textOrNull(body?.note, 'Комментарий', { max: 500 }),
      user.id,
    ],
  )
  return { id: Number(rows[0]!.id) }
})
