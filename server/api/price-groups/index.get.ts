import { requireUser } from '../../utils/auth'
import { useDb } from '../../db/client'

export default defineEventHandler(async (event) => {
  await requireUser(event)
  const { rows } = await (await useDb()).query(
    `select g.id, g.name, g.sort, g.category_id, c.name as category_name
       from price_groups g
       left join price_categories c on c.id = g.category_id
      order by c.sort nulls last, c.name nulls last, g.sort, g.name`,
  )
  return rows
})
