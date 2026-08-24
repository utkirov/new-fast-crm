import { requireRole } from '../../utils/auth'
import { useDb } from '../../db/client'

export default defineEventHandler(async (event) => {
  await requireRole(event, 'director', 'finance')
  const db = await useDb()
  const orderId = Number(getQuery(event).orderId ?? 0)
  const { rows } = await db.query(
    `select e.id, e.date, e.category, c.name as category_name, e.amount, e.note
       from expenses e join expense_categories c on c.code = e.category
      where ($1 = 0 or e.order_id = $1)
      order by e.date desc, e.id desc`,
    [orderId],
  )
  return rows
})
