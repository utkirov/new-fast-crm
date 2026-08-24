import { requireRole } from '../../utils/auth'
import { useDb } from '../../db/client'

/** Хэши паролей наружу не отдаём никогда — даже директору. */
export default defineEventHandler(async (event) => {
  await requireRole(event, 'director')
  const db = await useDb()
  const { rows } = await db.query(
    `select id, login, name, role, active, created_at from users
      order by active desc, name`,
  )
  return rows
})
