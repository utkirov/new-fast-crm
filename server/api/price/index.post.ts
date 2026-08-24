import { requireRole } from '../../utils/auth'
import { useDb } from '../../db/client'
import { text, int } from '../../utils/validate'
import { audit } from '../../utils/audit'
import { money } from '../../../shared/format'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'director')
  const body = await readBody(event)
  const name = text(body?.name, 'Наименование')
  const price = int(body?.price, 'Цена')

  const db = await useDb()
  const { rows } = await db.query<{ id: string }>(
    'insert into price_items (name, unit, price) values ($1,$2,$3) returning id',
    [name, text(body?.unit ?? 'шт', 'Единица', { max: 16 }), price],
  )
  const id = Number(rows[0]!.id)
  await audit(db, user, 'create', 'price_item', id, `Прайс: ${name} — ${money(price)}`)
  return { id }
})
