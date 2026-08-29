import { requireRole } from '../../utils/auth'
import { useDb } from '../../db/client'
import { text } from '../../utils/validate'
import { audit } from '../../utils/audit'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'director')
  const name = text((await readBody(event))?.name, 'Название категории', { max: 120 })

  const db = await useDb()
  if ((await db.query('select 1 from price_categories where name = $1', [name])).rows[0]) {
    throw createError({ statusCode: 400, message: `Категория «${name}» уже есть` })
  }
  const { rows } = await db.query<{ id: string }>(
    'insert into price_categories (name) values ($1) returning id', [name],
  )
  const id = Number(rows[0]!.id)
  await audit(db, user, 'create', 'price_category', id, `Категория прайса: ${name}`)
  return { id }
})
