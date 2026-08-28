import { createError } from 'h3'
import type { PGlite, Transaction } from '@electric-sql/pglite'
import { id as parseId, dec, intOrNull } from './validate'

/**
 * Соединение или открытая транзакция — снаружи разницы нет, обеим нужен
 * только query(). Роуты, которые пишут состав, зовут это внутри
 * db.transaction(): у PGlite одно соединение на процесс, и голые
 * begin/commit двух одновременных запросов перепутались бы между собой.
 */
export type Db = PGlite | Transaction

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
 *
 * Чек-лист при этом переносится по услуге: правка количества или цены не должна
 * снимать галки, которые цех уже проставил. Одна и та же услуга в заказе дважды
 * разбирается по очереди сверху вниз; убранная строка уносит свою галку с собой,
 * новая приходит чистой.
 */
export async function replaceItems(db: Db, orderId: number, items: ItemInput[]) {
  const before = await db.query<{ price_item_id: number | null, done: boolean, note: string | null }>(
    'select price_item_id, done, note from order_items where order_id = $1 order by sort, id',
    [orderId],
  )
  const kept = new Map<number, { done: boolean, note: string | null }[]>()
  for (const r of before.rows) {
    if (r.price_item_id === null || (!r.done && !r.note)) continue
    const q = kept.get(r.price_item_id) ?? []
    q.push({ done: r.done, note: r.note })
    kept.set(r.price_item_id, q)
  }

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

    const was = kept.get(it.priceItemId)?.shift()
    await db.query(
      `insert into order_items (order_id, sort, price_item_id, name_snapshot, unit, qty,
                                list_price, price, done, note)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [orderId, sort++, it.priceItemId, p.name, p.unit, it.qty, p.price,
       it.price ?? Number(p.price), was?.done ?? false, was?.note ?? null],
    )
  }
}
