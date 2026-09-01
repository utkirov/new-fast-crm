import { requireRole } from '../../utils/auth'
import { useDb } from '../../db/client'
import { id as parseId } from '../../utils/validate'
import { audit } from '../../utils/audit'
import { money } from '../../../shared/format'

/**
 * Удаление ошибочного возврата — тот же приём, что у оплаты и расхода:
 * убрать неверную запись, а не заводить встречную операцию. След остаётся
 * в audit_log, сумма и заказ пишутся туда до удаления.
 */
export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'director', 'finance')
  const refundId = parseId(getRouterParam(event, 'id'), 'Возврат')
  const db = await useDb()

  const { rows } = await db.query<{ amount: string, order_id: string }>(
    'delete from refunds where id = $1 returning amount, order_id', [refundId],
  )
  const gone = rows[0]
  if (!gone) throw createError({ statusCode: 404, message: 'Возврат не найден' })

  await audit(db, user, 'delete', 'refund', refundId,
    `Удалён возврат ${money(gone.amount)} по заказу ${gone.order_id}`, Number(gone.order_id))
  return { ok: true }
})
