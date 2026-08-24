import { requireRole } from '../../../utils/auth'
import { useDb } from '../../../db/client'
import { id as parseId } from '../../../utils/validate'
import { parseItems, replaceItems } from '../../../utils/order-items'
import { audit } from '../../../utils/audit'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'director', 'manager')
  const orderId = parseId(getRouterParam(event, 'id'), 'Заказ')
  const items = parseItems((await readBody(event))?.items)
  const db = await useDb()

  const exists = (await db.query('select 1 from orders where id = $1', [orderId])).rows[0]
  if (!exists) throw createError({ statusCode: 404, message: 'Заказ не найден' })

  await db.exec('begin;')
  try {
    await replaceItems(db, orderId, items)
    await db.exec('commit;')
  } catch (e) {
    await db.exec('rollback;')
    throw e
  }
  await audit(db, user, 'update', 'order', orderId, `Изменён состав, позиций: ${items.length}`)
  return { ok: true }
})
