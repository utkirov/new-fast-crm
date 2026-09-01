import { requireClient } from '../../../utils/portal'
import { useDb } from '../../../db/client'
import { id as parseId } from '../../../utils/validate'

/**
 * Один заказ клиента с составом.
 *
 * Условие по client_id стоит рядом с id заказа: чужой номер в адресе даёт
 * 404, а не чужой заказ. Из позиций приходят название, количество, цена и
 * сумма — ни list_price, ни price_changed, ни заметок цеха: это внутренняя
 * кухня, клиенту она ничего не объясняет.
 */
export default defineEventHandler(async (event) => {
  const me = await requireClient(event)
  const orderId = parseId(getRouterParam(event, 'id'), 'Заказ')
  const db = await useDb()

  const { rows } = await db.query(
    `select o.id, o.number, o.created_at, o.deadline, o.status, o.cancelled_at, o.comment, o.discount_percent,
            st.name as status_name, st.milestone, st.is_final,
            (o.deadline < app_today() and o.status < 40 and o.cancelled_at is null) as overdue,
            f.subtotal, f.total, f.paid, f.due,
            pr.items as items_total, pr.done as items_done, pr.ratio as progress
       from orders o
       join order_statuses st       on st.code = o.status
       join order_finance_public f  on f.id = o.id
       join order_progress pr       on pr.id = o.id
      where o.id = $1 and o.client_id = $2`,
    [orderId, me.id],
  )
  const order = rows[0]
  if (!order) throw createError({ statusCode: 404, message: 'Заказ не найден' })

  const items = await db.query(
    `select id, sort, name_snapshot, unit, qty, price, sum, done
       from order_items where order_id = $1 order by sort, id`,
    [orderId],
  )
  return { ...order, items: items.rows }
})
