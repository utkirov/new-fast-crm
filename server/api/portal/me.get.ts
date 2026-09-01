import { requireClient } from '../../utils/portal'
import { useDb } from '../../db/client'

/**
 * Кто вошёл и что у него накоплено.
 *
 * Колонки перечислены поимённо: `select *` однажды вынес бы в кабинет
 * password_hash, заметку менеджера или ручную скидку. Накопление и
 * действующая скидка считаются теми же функциями, что и внутри системы, —
 * клиент видит ровно то число, по которому ему считают заказ.
 */
export default defineEventHandler(async (event) => {
  const me = await requireClient(event)
  const db = await useDb()

  const { rows } = await db.query(
    `select c.id, c.name, c.type, c.phone, c.telegram, c.lang,
            s.accumulated,
            client_discount(c.id) as discount,
            b.balance as bonus_balance,
            (select count(*)::int from orders o where o.client_id = c.id)            as orders_total,
            (select count(*)::int from orders o
              where o.client_id = c.id and o.status < 40 and o.cancelled_at is null)        as orders_open
       from clients c
       join client_stats s on s.id = c.id
       join client_bonus b on b.id = c.id
      where c.id = $1`,
    [me.id],
  )
  const client = rows[0]
  if (!client) throw createError({ statusCode: 404, message: 'Клиент не найден' })

  // Долг по всем заказам — то, что клиенту важнее всего после «когда готово».
  const { rows: due } = await db.query<{ due: string }>(
    `select coalesce(sum(f.due), 0) as due
       from orders o join order_finance_public f on f.id = o.id
      where o.client_id = $1`,
    [me.id],
  )
  return { ...client, due: due[0]!.due }
})
