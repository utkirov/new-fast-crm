import { requireRole } from '../../utils/auth'
import { useDb } from '../../db/client'
import { text, int, id as parseId } from '../../utils/validate'

/**
 * Правка прайса не трогает уже созданные заказы: там лежат снапшоты
 * name_snapshot / unit / list_price на момент создания позиции.
 */
export default defineEventHandler(async (event) => {
  await requireRole(event, 'director')
  const itemId = parseId(getRouterParam(event, 'id'), 'Позиция прайса')
  const body = await readBody(event)
  const db = await useDb()
  const { rows } = await db.query(
    'update price_items set name = $2, unit = $3, price = $4, active = $5 where id = $1 returning id',
    [
      itemId,
      text(body?.name, 'Наименование'),
      text(body?.unit ?? 'шт', 'Единица', { max: 16 }),
      int(body?.price, 'Цена'),
      body?.active !== false,
    ],
  )
  if (!rows[0]) throw createError({ statusCode: 404, message: 'Позиция прайса не найдена' })
  return { ok: true }
})
