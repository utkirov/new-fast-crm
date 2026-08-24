import { requireRole } from '../utils/auth'
import { useDb } from '../db/client'

/** Справочник, а не свободный текст: по нему группируются отчёты фазы 3. */
export default defineEventHandler(async (event) => {
  await requireRole(event, 'director', 'finance')
  const db = await useDb()
  const { rows } = await db.query(
    'select code, name from expense_categories order by sort, code',
  )
  return rows
})
