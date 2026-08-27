import { requireUser } from '../../utils/auth'
import { useDb } from '../../db/client'

/**
 * Прайс видят все роли. Позиция приходит вместе с группой и сеткой тиражей —
 * страница прайса и форма состава показывают одно и то же, без второго запроса.
 */
export default defineEventHandler(async (event) => {
  await requireUser(event)
  const db = await useDb()
  const all = String(getQuery(event).all ?? '') === '1'

  const { rows } = await db.query(
    `select i.id, i.name, i.unit, i.price, i.active, i.group_id,
            g.name as group_name,
            coalesce(
              (select json_agg(json_build_object('min_qty', t.min_qty, 'price', t.price)
                               order by t.min_qty)
                 from price_tiers t where t.price_item_id = i.id),
              '[]'::json) as tiers
       from price_items i
       left join price_groups g on g.id = i.group_id
      where ($1 or i.active)
      order by g.sort nulls last, g.name nulls last, i.active desc, i.name`,
    [all],
  )
  return rows
})
