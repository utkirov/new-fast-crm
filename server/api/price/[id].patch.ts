import { requireRole } from '../../utils/auth'
import { useDb } from '../../db/client'
import { text, int, idOrNull, intOrNull, imageOrNull, colorList, id as parseId } from '../../utils/validate'
import { parseTiers, replaceTiers } from '../../utils/price-tiers'
import { audit } from '../../utils/audit'
import { money } from '../../../shared/format'

/**
 * Правка прайса не трогает уже созданные заказы: там лежат снапшоты
 * name_snapshot / unit / list_price на момент создания позиции.
 */
export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'director')
  const itemId = parseId(getRouterParam(event, 'id'), 'Позиция прайса')
  const body = await readBody(event)
  const name = text(body?.name, 'Наименование')
  const price = int(body?.price, 'Цена')
  const cost = intOrNull(body?.cost, 'Закупка')
  const isOutsource = body?.is_outsource === true
  const image = imageOrNull(body?.image)
  const colors = colorList(body?.colors)
  const tiers = parseTiers(body?.tiers)

  const db = await useDb()
  const before = (await db.query<{ price: string }>(
    'select price from price_items where id = $1', [itemId],
  )).rows[0]
  if (!before) throw createError({ statusCode: 404, message: 'Позиция прайса не найдена' })

  await db.query(
    `update price_items set name = $2, unit = $3, price = $4, active = $5, group_id = $6,
            cost = $7, image = $8, colors = $9, is_outsource = $10
      where id = $1`,
    [itemId, name, text(body?.unit ?? 'шт', 'Единица', { max: 16 }), price,
     body?.active !== false, idOrNull(body?.group_id, 'Группа'), cost, image, colors, isOutsource],
  )
  await replaceTiers(db, itemId, tiers)

  const changed = Number(before.price) !== price
    ? `${name}: ${money(before.price)} → ${money(price)}`
    : `${name} — изменено описание`
  await audit(db, user, 'update', 'price_item', itemId, `Прайс: ${changed}`)
  return { ok: true }
})
