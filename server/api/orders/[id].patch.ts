import { requireRole, requireOwnOrder } from '../../utils/auth'
import { useDb } from '../../db/client'
import { textOrNull, isoDate, id as parseId } from '../../utils/validate'
import { audit } from '../../utils/audit'

/** Менять можно срок и комментарий. Клиент и скидка заморожены — их стережёт база. */
export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'director', 'manager')
  const orderId = parseId(getRouterParam(event, 'id'), 'Заказ')
  const body = await readBody(event)
  const db = await useDb()
  await requireOwnOrder(db, user, orderId)

  const { rows } = await db.query(
    'update orders set deadline = $2, comment = $3 where id = $1 returning id',
    [
      orderId,
      isoDate(body?.deadline, 'Срок готовности'),
      textOrNull(body?.comment, 'Комментарий', { max: 1000 }),
    ],
  )
  if (!rows[0]) throw createError({ statusCode: 404, message: 'Заказ не найден' })

  await audit(db, user, 'update', 'order', orderId, 'Изменены срок или комментарий', orderId)
  return { ok: true }
})
