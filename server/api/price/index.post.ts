import { requireRole } from '../../utils/auth'
import { useDb } from '../../db/client'
import { text, int } from '../../utils/validate'

export default defineEventHandler(async (event) => {
  await requireRole(event, 'director')
  const body = await readBody(event)
  const db = await useDb()
  const { rows } = await db.query<{ id: string }>(
    'insert into price_items (name, unit, price) values ($1,$2,$3) returning id',
    [
      text(body?.name, 'Наименование'),
      text(body?.unit ?? 'шт', 'Единица', { max: 16 }),
      int(body?.price, 'Цена'),
    ],
  )
  return { id: Number(rows[0]!.id) }
})
