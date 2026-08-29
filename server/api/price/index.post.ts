import { requireRole } from '../../utils/auth'
import { useDb } from '../../db/client'
import { text, int, idOrNull, intOrNull, imageOrNull, colorList } from '../../utils/validate'
import { parseTiers, replaceTiers } from '../../utils/price-tiers'
import { audit } from '../../utils/audit'
import { money } from '../../../shared/format'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'director')
  const body = await readBody(event)
  const name = text(body?.name, 'Наименование')
  const price = int(body?.price, 'Цена')
  const cost = intOrNull(body?.cost, 'Закупка')
  const isOutsource = body?.is_outsource === true
  const image = imageOrNull(body?.image)
  const colors = colorList(body?.colors)
  const tiers = parseTiers(body?.tiers)

  const db = await useDb()
  const { rows } = await db.query<{ id: string }>(
    `insert into price_items (name, unit, price, cost, is_outsource, image, colors, group_id)
     values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
    [name, text(body?.unit ?? 'шт', 'Единица', { max: 16 }), price, cost, isOutsource, image, colors,
     idOrNull(body?.group_id, 'Группа')],
  )
  const id = Number(rows[0]!.id)
  await replaceTiers(db, id, tiers)
  await audit(db, user, 'create', 'price_item', id, `Прайс: ${name} — ${money(price)}`)
  return { id }
})
