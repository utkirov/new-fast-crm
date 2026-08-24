import { requireUser } from '../../utils/auth'
import { useDb } from '../../db/client'
import { id as parseId } from '../../utils/validate'

export default defineEventHandler(async (event) => {
  await requireUser(event)
  const clientId = parseId(getRouterParam(event, 'id'), 'Клиент')
  const db = await useDb()

  const { rows } = await db.query(
    `select c.*, s.accumulated, client_discount(c.id) as discount
       from clients c join client_stats s on s.id = c.id
      where c.id = $1`,
    [clientId],
  )
  if (!rows[0]) throw createError({ statusCode: 404, message: 'Клиент не найден' })
  return rows[0]
})
