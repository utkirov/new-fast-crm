import { requireRole } from '../../../utils/auth'
import { useDb } from '../../../db/client'
import { id as parseId } from '../../../utils/validate'
import { audit } from '../../../utils/audit'
import { sendInBackground } from '../../../utils/telegram'
import { orderCancelledMessage } from '../../../notify/messages'

/**
 * Отмена заказа — разумное умолчание по открытому вопросу CLAUDE.md, ждёт
 * подтверждения заказчиком. Директор — та же граница чувствительности,
 * что у возврата статуса на шаг назад.
 *
 * cancelled_at, а не переход по order_statuses: отменить нужно с любого
 * статуса, а справочник статусов допускает шаг только на одну позицию.
 * Выданный заказ (40) не отменяем — по нему уже всё исполнено, для этого
 * случая в CLAUDE.md отдельный открытый вопрос про возвраты.
 */
export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'director')
  const orderId = parseId(getRouterParam(event, 'id'), 'Заказ')
  const db = await useDb()

  const current = (await db.query<{ status: number, cancelled_at: string | null, number: string, client_name: string }>(
    `select o.status, o.cancelled_at, o.number, c.name as client_name
       from orders o join clients c on c.id = o.client_id
      where o.id = $1`,
    [orderId],
  )).rows[0]
  if (!current) throw createError({ statusCode: 404, message: 'Заказ не найден' })
  if (current.cancelled_at) throw createError({ statusCode: 400, message: 'Заказ уже отменён' })
  if (Number(current.status) >= 40) {
    throw createError({ statusCode: 400, message: 'Выданный заказ не отменяется — для этого случая нужен возврат' })
  }

  await db.query('update orders set cancelled_at = now() where id = $1', [orderId])
  await audit(db, user, 'update', 'order', orderId, `Заказ ${current.number} отменён`, orderId)
  sendInBackground(orderCancelledMessage(current.number, current.client_name))

  return { ok: true }
})
