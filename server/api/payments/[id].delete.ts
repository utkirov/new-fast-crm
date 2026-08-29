import { requireRole } from '../../utils/auth'
import { useDb } from '../../db/client'
import { id as parseId } from '../../utils/validate'
import { audit } from '../../utils/audit'
import { money } from '../../../shared/format'

/**
 * Удаление оплаты — способ убрать ошибочную запись, а не оформить возврат.
 * Возвраты в скоупе не предусмотрены, и класть их сюда нельзя: возврат должен
 * быть виден в истории, а удаление её как раз стирает. В журнале след
 * остаётся — сумма и заказ записаны в audit_log до удаления.
 */
export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'director', 'finance')
  const paymentId = parseId(getRouterParam(event, 'id'), 'Оплата')
  const db = await useDb()

  const { rows } = await db.query<{ amount: string, order_id: string }>(
    'delete from payments where id = $1 returning amount, order_id', [paymentId],
  )
  const gone = rows[0]
  if (!gone) throw createError({ statusCode: 404, message: 'Оплата не найдена' })

  await audit(db, user, 'delete', 'payment', paymentId,
    `Удалена оплата ${money(gone.amount)} по заказу ${gone.order_id}`, Number(gone.order_id))
  return { ok: true }
})
