import { requireUser, canSeeFinance, financeView, requireOwnOrder } from '../../utils/auth'
import { useDb } from '../../db/client'
import { id as parseId } from '../../utils/validate'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const orderId = parseId(getRouterParam(event, 'id'), 'Заказ')
  const db = await useDb()
  await requireOwnOrder(db, user, orderId)

  const view = financeView(user.role)
  const money = canSeeFinance(user.role)
    ? 'f.subtotal, f.total, f.paid, f.refunded, f.bonus_redeemed, f.due, f.spent, f.profit, f.margin'
    : 'f.subtotal, f.total, f.paid, f.refunded, f.bonus_redeemed, f.due'

  const { rows } = await db.query(
    `select o.id, o.number, o.created_at, o.deadline, o.status, o.cancelled_at, o.discount_percent, o.comment,
            c.id as client_id, c.name as client_name, c.phone as client_phone, c.lang as client_lang,
            c.type as client_type, c.telegram as client_telegram,
            c.contact_name as client_contact_name, c.contact_role as client_contact_role,
            u.name as manager_name,
            st.name as status_name, st.milestone, st.is_final,
            (o.deadline < app_today() and o.status < 40 and o.cancelled_at is null) as overdue,
            b.balance as client_bonus_balance,
            ${money}
       from orders o
       join clients c        on c.id = o.client_id
       join order_statuses st on st.code = o.status
       join ${view} f         on f.id = o.id
       join client_bonus b    on b.id = o.client_id
       left join users u      on u.id = o.manager_id
      where o.id = $1`,
    [orderId],
  )
  const order = rows[0]
  if (!order) throw createError({ statusCode: 404, message: 'Заказ не найден' })

  // Порядок явный: без order by Postgres не гарантирует его между запросами,
  // и позиции прыгали бы в чеке от скачивания к скачиванию.
  const items = await db.query(
    `select id, sort, price_item_id, name_snapshot, unit, qty, list_price, price, sum,
            price_changed, done, note
       from order_items where order_id = $1 order by sort, id`,
    [orderId],
  )
  return { ...order, items: items.rows }
})
