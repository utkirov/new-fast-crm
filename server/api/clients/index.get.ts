import { requireUser } from '../../utils/auth'
import { useDb } from '../../db/client'

/** Список клиентов. Накопление и действующая скидка считаются в базе. */
export default defineEventHandler(async (event) => {
  await requireUser(event)
  const db = await useDb()
  const q = String(getQuery(event).q ?? '').trim()

  const { rows } = await db.query(
    `select c.id, c.name, c.type, c.phone, c.lang, c.active,
            c.start_amount, c.manual_discount,
            s.accumulated,
            client_discount(c.id) as discount,
            count(o.id)::int      as orders_count
       from clients c
       join client_stats s on s.id = c.id
       left join orders o on o.client_id = c.id
      where ($1 = '' or c.name ilike '%' || $1 || '%'
                     or coalesce(c.phone, '') ilike '%' || $1 || '%')
      group by c.id, s.accumulated
      order by c.active desc, c.name`,
    [q],
  )
  return rows
})
