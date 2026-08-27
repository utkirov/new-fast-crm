import { createError } from 'h3'
import type { PGlite } from '@electric-sql/pglite'
import { id as parseId, dec, intOrNull } from './validate'

export interface ItemInput {
  priceItemId: number
  qty: number
  /** null — берём цену прайса как есть */
  price: number | null
}

export function parseItems(raw: unknown): ItemInput[] {
  if (raw === undefined || raw === null) return []
  if (!Array.isArray(raw)) throw createError({ statusCode: 400, message: 'Состав заказа передан неверно' })
  return raw.map(r => ({
    priceItemId: parseId((r as any)?.priceItemId, 'Позиция прайса'),
    qty: dec((r as any)?.qty, 'Количество', { min: 0.001 }),
    price: intOrNull((r as any)?.price, 'Цена'),
  }))
}

/**
 * Состав заказа переписывается целиком: строк единицы, отдельная синхронизация
 * по id стоила бы больше кода, чем экономила.
 *
 * Снапшоты берутся из прайса здесь, а не из тела запроса. Иначе клиент прислал бы
 * свою list_price и метка отклонения цены показывала бы неправду.
 */
export async function replaceItems(db: PGlite, orderId: number, items: ItemInput[]) {
  await db.query('delete from order_items where order_id = $1', [orderId])

  let sort = 0
  for (const it of items) {
    // ponytail: запрос на строку. Позиций в заказе единицы, соединение всё равно одно.
    // price_for сам выбирает подходящий тираж, а при их отсутствии — розницу.
    const { rows } = await db.query<{ name: string, unit: string, price: string }>(
      'select p.name, p.unit, price_for(p.id, $2) as price from price_items p where p.id = $1',
      [it.priceItemId, it.qty],
    )
    const p = rows[0]
    if (!p) throw createError({ statusCode: 400, message: 'Позиция прайса не найдена' })

    await db.query(
      `insert into order_items (order_id, sort, price_item_id, name_snapshot, unit, qty, list_price, price)
       values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [orderId, sort++, it.priceItemId, p.name, p.unit, it.qty, p.price, it.price ?? Number(p.price)],
    )
  }
}
