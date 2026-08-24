import { requireUser } from '../../utils/auth'
import { useDb } from '../../db/client'

/**
 * Список клиентов. Накопление, действующая скидка и дебиторка считаются в базе.
 *
 * Долг берётся из order_finance_public: там нет ни расхода, ни прибыли,
 * поэтому список одинаково безопасен для любой роли.
 */
export default defineEventHandler(async (event) => {
  await requireUser(event)
  const db = await useDb()
  const query = getQuery(event)
  const q = String(query.q ?? '').trim()
  const debtorsOnly = String(query.debtors ?? '') === '1'

  const { rows } = await db.query(
    `select c.id, c.name, c.type, c.phone, c.lang, c.active,
            c.start_amount, c.manual_discount,
            s.accumulated,
            client_discount(c.id)      as discount,
            count(o.id)::int           as orders_count,
            coalesce(sum(f.due), 0)    as debt
       from clients c
       join client_stats s on s.id = c.id
       left join orders o on o.client_id = c.id
       left join order_finance_public f on f.id = o.id
      where ($1 = '' or c.name ilike '%' || $1 || '%'
                     or coalesce(c.phone, '') ilike '%' || $1 || '%')
      group by c.id, s.accumulated
     having (not $2 or coalesce(sum(f.due), 0) > 0)
      order by c.active desc, c.name`,
    [q, debtorsOnly],
  )
  return rows
})
