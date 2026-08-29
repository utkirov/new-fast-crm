import { createError } from 'h3'
import type { Db } from '../db/types'
import { dec, int, intOrNull } from './validate'

export interface TierInput {
  min_qty: number
  price: number
  /** undefined — не трогать закупку тиража; null/число — задать явно. */
  cost?: number | null
}

export function parseTiers(raw: unknown): TierInput[] {
  if (raw === undefined || raw === null) return []
  if (!Array.isArray(raw)) throw createError({ statusCode: 400, message: 'Тиражи переданы неверно' })
  const list = raw.map((r) => {
    const obj = (r ?? {}) as Record<string, unknown>
    const t: TierInput = {
      min_qty: dec(obj.min_qty, 'Тираж', { min: 0.001 }),
      price: int(obj.price, 'Цена тиража'),
    }
    if ('cost' in obj) t.cost = intOrNull(obj.cost, 'Закупка тиража')
    return t
  })
  const seen = new Set<number>()
  for (const t of list) {
    if (seen.has(t.min_qty)) {
      throw createError({ statusCode: 400, message: `Тираж ${t.min_qty} указан дважды` })
    }
    seen.add(t.min_qty)
  }
  return list
}

/**
 * Сетка переписывается целиком — строк единицы, сверять по id дороже.
 *
 * Закупочная цена тиража: если клиент явно прислал `cost` (директор правит
 * себестоимость руками или включает/выключает аутсорс), берём её; иначе
 * переносим прежнее значение по тиражу — так работал импорт из файла
 * подрядчика, и это поведение не меняем.
 */
export async function replaceTiers(db: Db, itemId: number, tiers: TierInput[]) {
  const before = await db.query<{ min_qty: string, cost: string | null }>(
    'select min_qty, cost from price_tiers where price_item_id = $1', [itemId],
  )
  const prevCost = new Map(before.rows.map(r => [Number(r.min_qty), r.cost]))

  await db.query('delete from price_tiers where price_item_id = $1', [itemId])
  for (const t of tiers) {
    const cost = t.cost !== undefined ? t.cost : (prevCost.get(t.min_qty) ?? null)
    await db.query(
      'insert into price_tiers (price_item_id, min_qty, price, cost) values ($1,$2,$3,$4)',
      [itemId, t.min_qty, t.price, cost],
    )
  }
}
