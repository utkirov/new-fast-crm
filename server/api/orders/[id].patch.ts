import { requireRole } from '../../utils/auth'
import { useDb } from '../../db/client'
import { textOrNull, isoDate, id as parseId } from '../../utils/validate'

/** Менять можно срок и комментарий. Клиент и скидка заморожены — их стережёт база. */
export default defineEventHandler(async (event) => {
  await requireRole(event, 'director', 'manager')
  const orderId = parseId(getRouterParam(event, 'id'), 'Заказ')
  const body = await readBody(event)
  const db = await useDb()

  const { rows } = await db.query(
    'update orders set deadline = $2, comment = $3 where id = $1 returning id',
    [
      orderId,
      isoDate(body?.deadline, 'Срок готовности'),
      textOrNull(body?.comment, 'Комментарий', { max: 1000 }),
    ],
  )
  if (!rows[0]) throw createError({ statusCode: 404, message: 'Заказ не найден' })
  return { ok: true }
})
