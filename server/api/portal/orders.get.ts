import { requireClient } from '../../utils/portal'
import { useDb } from '../../db/client'

/**
 * Заказы клиента — только его собственные.
 *
 * Фильтр по client_id стоит в запросе, а не в коде поверх общего списка:
 * так «показать все» невозможно даже по ошибке. Финансы берутся из
 * order_finance_public — представления, в котором расхода, прибыли и маржи
 * физически нет, того же, что видит менеджер.
 */
export default defineEventHandler(async (event) => {
  const me = await requireClient(event)
  const db = await useDb()

  const { rows } = await db.query(
    `select o.id, o.number, o.created_at, o.deadline, o.status, o.cancelled_at, o.comment,
            st.name as status_name, st.milestone, st.is_final,
            (o.deadline < app_today() and o.status < 40 and o.cancelled_at is null) as overdue,
            f.subtotal, f.total, f.paid, f.due,
            pr.items as items_total, pr.done as items_done, pr.ratio as progress
       from orders o
       join order_statuses st        on st.code = o.status
       join order_finance_public f   on f.id = o.id
       join order_progress pr        on pr.id = o.id
      where o.client_id = $1
      order by o.created_at desc, o.id desc`,
    [me.id],
  )
  return rows
})
