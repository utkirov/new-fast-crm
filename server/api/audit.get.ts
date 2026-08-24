import { requireRole } from '../utils/auth'
import { useDb } from '../db/client'

/** Журнал действий. Только чтение: записи не правятся и не удаляются. */
export default defineEventHandler(async (event) => {
  await requireRole(event, 'director')
  const db = await useDb()
  const limit = Math.min(Number(getQuery(event).limit ?? 200) || 200, 500)
  const { rows } = await db.query(
    `select id, at, user_name, action, entity, entity_id, summary
       from audit_log order by at desc, id desc limit $1`,
    [limit],
  )
  return rows
})
