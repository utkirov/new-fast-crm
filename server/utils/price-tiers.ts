import { createError } from 'h3'
import type { PGlite } from '@electric-sql/pglite'
import { dec, int } from './validate'

export interface TierInput { min_qty: number, price: number }

export function parseTiers(raw: unknown): TierInput[] {
  if (raw === undefined || raw === null) return []
  if (!Array.isArray(raw)) throw createError({ statusCode: 400, message: 'Тиражи переданы неверно' })
  const list = raw.map(r => ({
    min_qty: dec((r as any)?.min_qty, 'Тираж', { min: 0.001 }),
    price: int((r as any)?.price, 'Цена тиража'),
  }))
  const seen = new Set<number>()
  for (const t of list) {
    if (seen.has(t.min_qty)) {
      throw createError({ statusCode: 400, message: `Тираж ${t.min_qty} указан дважды` })
    }
    seen.add(t.min_qty)
  }
  return list
}

/** Сетка переписывается целиком — строк единицы, сверять по id дороже. */
export async function replaceTiers(db: PGlite, itemId: number, tiers: TierInput[]) {
  await db.query('delete from price_tiers where price_item_id = $1', [itemId])
  for (const t of tiers) {
    await db.query(
      'insert into price_tiers (price_item_id, min_qty, price) values ($1,$2,$3)',
      [itemId, t.min_qty, t.price],
    )
  }
}
