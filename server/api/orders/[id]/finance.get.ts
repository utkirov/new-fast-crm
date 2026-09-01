import { requireRole } from '../../../utils/auth'
import { useDb } from '../../../db/client'
import { id as parseId } from '../../../utils/validate'

/**
 * Отдельный роут, а не поля в карточке заказа: расходы и прибыль закрыты ролью,
 * и менеджер получает 403 ещё до того, как база что-то посчитает.
 */
export default defineEventHandler(async (event) => {
  await requireRole(event, 'director', 'finance')
  const orderId = parseId(getRouterParam(event, 'id'), 'Заказ')
  const db = await useDb()

  const { rows } = await db.query(
    `select f.subtotal, f.total, f.paid, f.refunded, f.bonus_redeemed, f.due, f.spent, f.profit, f.margin
       from order_finance f where f.id = $1`,
    [orderId],
  )
  if (!rows[0]) throw createError({ statusCode: 404, message: 'Заказ не найден' })

  const payments = await db.query(
    `select id, date, amount, kind, method, note from payments
      where order_id = $1 order by date desc, id desc`,
    [orderId],
  )
  const expenses = await db.query(
    `select e.id, e.date, e.category, c.name as category_name, e.amount, e.note
       from expenses e join expense_categories c on c.code = e.category
      where e.order_id = $1 order by e.date desc, e.id desc`,
    [orderId],
  )
  const bonusRedemptions = await db.query(
    `select id, date, amount from bonus_redemptions
      where order_id = $1 order by date desc, id desc`,
    [orderId],
  )
  const refunds = await db.query(
    `select id, date, amount, note from refunds
      where order_id = $1 order by date desc, id desc`,
    [orderId],
  )

  return {
    ...rows[0], payments: payments.rows, expenses: expenses.rows,
    bonus_redemptions: bonusRedemptions.rows, refunds: refunds.rows,
  }
})
