import { requireUser } from '../utils/auth'
import { useDb } from '../db/client'

/** Справочник статусов. Шаг 10 оставляет место под промежуточные. */
export default defineEventHandler(async (event) => {
  await requireUser(event)
  const db = await useDb()
  const { rows } = await db.query(
    'select code, name, milestone, is_final from order_statuses order by code',
  )
  return rows
})
