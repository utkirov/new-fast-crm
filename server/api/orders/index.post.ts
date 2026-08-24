import { requireRole } from '../../utils/auth'
import { useDb } from '../../db/client'
import { textOrNull, isoDate, id as parseId } from '../../utils/validate'
import { parseItems, replaceItems } from '../../utils/order-items'
import { audit } from '../../utils/audit'
import { sendInBackground } from '../../utils/telegram'
import { orderCreatedMessage } from '../../notify/messages'

/**
 * Скидку не передаём: её проставляет триггер по клиенту и после этого
 * она в заказе заморожена.
 */
export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'director', 'manager')
  const body = await readBody(event)

  const clientId = parseId(body?.clientId, 'Клиент')
  const deadline = isoDate(body?.deadline, 'Срок готовности')
  const comment = textOrNull(body?.comment, 'Комментарий', { max: 1000 })
  const items = parseItems(body?.items)

  const db = await useDb()
  await db.exec('begin;')
  try {
    const { rows } = await db.query<{ id: string, number: string }>(
      `insert into orders (client_id, manager_id, deadline, comment)
       values ($1,$2,$3,$4) returning id, number`,
      [clientId, user.id, deadline, comment],
    )
    const order = rows[0]!
    await replaceItems(db, Number(order.id), items)
    await db.exec('commit;')
    await audit(db, user, 'create', 'order', Number(order.id),
      `Заказ ${order.number}, позиций: ${items.length}`)

    const message = await orderCreatedMessage(db, Number(order.id))
    if (message) sendInBackground(message)

    return { id: Number(order.id), number: order.number }
  } catch (e) {
    await db.exec('rollback;')
    throw e
  }
})
