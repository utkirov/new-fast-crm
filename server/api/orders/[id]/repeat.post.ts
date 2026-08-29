import { requireRole, requireOwnOrder } from '../../../utils/auth'
import { useDb } from '../../../db/client'
import { isoDate, id as parseId } from '../../../utils/validate'
import { replaceItems } from '../../../utils/order-items'
import { audit } from '../../../utils/audit'
import { sendInBackground } from '../../../utils/telegram'
import { orderCreatedMessage } from '../../../notify/messages'

/**
 * Повтор заказа: тот же клиент, тот же состав, новый срок.
 *
 * Типография живёт повторами — визитки заказывают четвёртый раз подряд.
 * Копируются только ссылка на прайс и количество: цена берётся заново через
 * price_for, снапшоты названия и единицы тоже пишутся свежие, а скидка
 * замораживается триггером по сегодняшнему уровню клиента. Повтор поэтому
 * получается актуальным, а не слепком прошлогодних цифр.
 *
 * Позиции, удалённые из прайса, переносить не из чего: price_item_id у них
 * обнулён при удалении. Такие строки пропускаем и говорим сколько.
 */
export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'director', 'manager')
  const sourceId = parseId(getRouterParam(event, 'id'), 'Заказ')
  const deadline = isoDate((await readBody(event))?.deadline, 'Срок готовности')
  const db = await useDb()
  await requireOwnOrder(db, user, sourceId)

  const source = (await db.query<{ client_id: string, number: string, comment: string | null }>(
    'select client_id, number, comment from orders where id = $1', [sourceId],
  )).rows[0]
  if (!source) throw createError({ statusCode: 404, message: 'Заказ не найден' })

  const old = (await db.query<{ price_item_id: string | null, qty: string }>(
    `select price_item_id, qty from order_items
      where order_id = $1 order by sort, id`, [sourceId],
  )).rows

  const items = old
    .filter(r => r.price_item_id !== null)
    .map(r => ({ priceItemId: Number(r.price_item_id), qty: Number(r.qty), price: null }))

  if (!items.length) {
    throw createError({
      statusCode: 400,
      message: 'Повторять нечего: ни одной позиции заказа в прайсе больше нет',
    })
  }

  const order = await db.transaction(async (tx) => {
    const { rows } = await tx.query<{ id: string, number: string }>(
      `insert into orders (client_id, manager_id, deadline, comment)
       values ($1,$2,$3,$4) returning id, number`,
      [Number(source.client_id), user.id, deadline, source.comment],
    )
    const created = rows[0]!
    await replaceItems(tx, Number(created.id), items)
    return created
  })

  const skipped = old.length - items.length
  await audit(db, user, 'create', 'order', Number(order.id),
    `Заказ ${order.number} — повтор ${source.number}, позиций: ${items.length}`
    + (skipped ? `, пропущено (нет в прайсе): ${skipped}` : ''), Number(order.id))

  const message = await orderCreatedMessage(db, Number(order.id))
  if (message) sendInBackground(message)

  return { id: Number(order.id), number: order.number, items: items.length, skipped }
})
