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

  // db.transaction, а не exec('begin'): соединение у PGlite одно на процесс,
  // и голые begin/commit двух одновременных запросов складываются в одну
  // транзакцию — откат первого унёс бы записи второго. transaction() берёт
  // на себя эксклюзивную блокировку соединения.
  const order = await db.transaction(async (tx) => {
    const { rows } = await tx.query<{ id: string, number: string }>(
      `insert into orders (client_id, manager_id, deadline, comment)
       values ($1,$2,$3,$4) returning id, number`,
      [clientId, user.id, deadline, comment],
    )
    const created = rows[0]!
    await replaceItems(tx, Number(created.id), items)
    return created
  })

  await audit(db, user, 'create', 'order', Number(order.id),
    `Заказ ${order.number}, позиций: ${items.length}`, Number(order.id))

  // Заказ без состава — черновик: сумма нулевая, и уведомление «Сумма
  // договора: 0 сум» только сбивает с толку. Уйдёт, когда появятся позиции.
  if (items.length) {
    const message = await orderCreatedMessage(db, Number(order.id))
    if (message) sendInBackground(message)
  }

  return { id: Number(order.id), number: order.number }
})
