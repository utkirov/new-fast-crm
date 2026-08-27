import { requireUser } from '../../utils/auth'
import { useDb } from '../../db/client'

export default defineEventHandler(async (event) => {
  await requireUser(event)
  const { rows } = await (await useDb()).query(
    'select id, name, sort from price_groups order by sort, name',
  )
  return rows
})
