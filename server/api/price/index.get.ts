import { requireUser, canSeeFinance } from '../../utils/auth'
import { useDb } from '../../db/client'

/**
 * Прайс видят все роли. Позиция приходит вместе с группой и сеткой тиражей —
 * страница прайса и форма состава показывают одно и то же, без второго запроса.
 *
 * Закупочная цена аутсорса — тот же класс данных, что spent и profit:
 * менеджеру она не приходит вовсе. Не скрыта в интерфейсе, а вырезана
 * запросом, как в order_finance_public. Фото и цвета финансовыми не
 * являются — идут всем ролям.
 */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const db = await useDb()
  const all = String(getQuery(event).all ?? '') === '1'
  const withCost = canSeeFinance(user.role)

  const { rows } = await db.query(
    `select i.id, i.name, i.unit, i.price, i.active, i.group_id, i.image, i.colors,
            i.is_outsource,
            case when $2 then i.cost end as cost,
            g.name as group_name, g.category_id, c.name as category_name,
            coalesce(
              (select json_agg(json_build_object(
                                 'min_qty', t.min_qty, 'price', t.price,
                                 'cost', case when $2 then t.cost end)
                               order by t.min_qty)
                 from price_tiers t where t.price_item_id = i.id),
              '[]'::json) as tiers
       from price_items i
       left join price_groups g on g.id = i.group_id
       left join price_categories c on c.id = g.category_id
      where ($1 or i.active)
      order by c.sort nulls last, c.name nulls last, g.sort nulls last, g.name nulls last,
               i.active desc, i.name`,
    [all, withCost],
  )
  return rows
})
