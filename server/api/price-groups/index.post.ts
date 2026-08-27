import { requireRole } from '../../utils/auth'
import { useDb } from '../../db/client'
import { text } from '../../utils/validate'
import { audit } from '../../utils/audit'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'director')
  const name = text((await readBody(event))?.name, 'Название группы', { max: 120 })

  const db = await useDb()
  if ((await db.query('select 1 from price_groups where name = $1', [name])).rows[0]) {
    throw createError({ statusCode: 400, message: `Группа «${name}» уже есть` })
  }
  const { rows } = await db.query<{ id: string }>(
    'insert into price_groups (name) values ($1) returning id', [name],
  )
  const id = Number(rows[0]!.id)
  await audit(db, user, 'create', 'price_group', id, `Группа прайса: ${name}`)
  return { id }
})
