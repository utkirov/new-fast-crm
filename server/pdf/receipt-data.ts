import type { Db } from '../db/types'
import type { ReceiptData } from './receipt'

/**
 * Сбор данных чека. Финансы берутся только из order_finance_public —
 * расходов, прибыли и маржи в этом представлении нет, так что попасть
 * в документ им неоткуда.
 */
export async function receiptData(db: Db, orderId: number): Promise<ReceiptData | null> {
  const { rows } = await db.query<any>(
    `select o.number, o.created_at, o.deadline, o.discount_percent,
            c.name as client_name, c.phone as client_phone, c.lang,
            f.subtotal, f.total, f.paid, f.bonus_redeemed, f.due
       from orders o
       join clients c on c.id = o.client_id
       join order_finance_public f on f.id = o.id
      where o.id = $1`,
    [orderId],
  )
  const o = rows[0]
  if (!o) return null

  // Порядок задан явно: без него Postgres не гарантирует одинаковый порядок строк,
  // и позиции прыгали бы между скачиваниями одного заказа.
  const items = await db.query<any>(
    `select name_snapshot, unit, qty, price, sum from order_items
      where order_id = $1 order by sort, id`,
    [orderId],
  )

  return {
    number: o.number,
    date: o.created_at,
    deadline: o.deadline,
    clientName: o.client_name,
    clientPhone: o.client_phone,
    lang: o.lang,
    items: items.rows.map(r => ({
      name: r.name_snapshot, unit: r.unit, qty: r.qty, price: r.price, sum: r.sum,
    })),
    subtotal: o.subtotal,
    discountPercent: Number(o.discount_percent),
    total: o.total,
    paid: o.paid,
    bonusRedeemed: o.bonus_redeemed,
    due: o.due,
  }
}
