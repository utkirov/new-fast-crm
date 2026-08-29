import { requireUser } from '../../utils/auth'
import { useDb } from '../../db/client'

/** Категории видят все роли — та же граница, что у групп: это не деньги. */
export default defineEventHandler(async (event) => {
  await requireUser(event)
  const { rows } = await (await useDb()).query(
    'select id, name, sort from price_categories order by sort, name',
  )
  return rows
})
