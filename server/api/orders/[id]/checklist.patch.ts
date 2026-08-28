import { requireRole } from '../../../utils/auth'
import { useDb } from '../../../db/client'
import { id as parseId, textOrNull } from '../../../utils/validate'

/**
 * Чек-лист по позициям заказа: галка «сделано» и заметка цеха.
 *
 * Права те же, что у смены статуса, — директор и менеджер: это одна и та же
 * работа, только мельче. Финансист заказ не двигает.
 *
 * Позиция ищется вместе с заказом: без этого чужой id в теле запроса правил
 * бы чек-лист соседнего заказа.
 */
export default defineEventHandler(async (event) => {
  await requireRole(event, 'director', 'manager')
  const orderId = parseId(getRouterParam(event, 'id'), 'Заказ')
  const body = await readBody(event)
  const itemId = parseId(body?.itemId, 'Позиция')
  const db = await useDb()

  // Приходит либо галка, либо заметка, либо обе: coalesce оставляет как было.
  const done = typeof body?.done === 'boolean' ? body.done : null
  const note = 'note' in (body ?? {}) ? textOrNull(body?.note, 'Заметка', { max: 500 }) : undefined

  const { rows } = await db.query<{ id: string }>(
    `update order_items
        set done = coalesce($3, done),
            note = case when $4 then $5 else note end
      where id = $2 and order_id = $1
      returning id`,
    [orderId, itemId, done, note !== undefined, note ?? null],
  )
  if (!rows.length) throw createError({ statusCode: 404, message: 'Позиция не найдена в этом заказе' })
  return { ok: true }
})
