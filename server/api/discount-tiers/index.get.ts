import { requireRole } from '../../utils/auth'
import { useDb } from '../../db/client'

export default defineEventHandler(async (event) => {
  await requireRole(event, 'director')
  const db = await useDb()
  const { rows } = await db.query(
    'select id, min_amount, percent from discount_tiers order by min_amount',
  )
  return rows
})
