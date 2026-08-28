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

/**
 * Сетка переписывается целиком — строк единицы, сверять по id дороже.
 *
 * Закупочная цена при этом переносится по тиражу: она приходит из файла
 * подрядчика, а не из формы прайса. Без переноса правка названия услуги
 * обнуляла бы расход по аутсорсу, и заказ показывал бы стопроцентную прибыль.
 */
export async function replaceTiers(db: PGlite, itemId: number, tiers: TierInput[]) {
  const before = await db.query<{ min_qty: string, cost: string | null }>(
    'select min_qty, cost from price_tiers where price_item_id = $1', [itemId],
  )
  const cost = new Map(before.rows.map(r => [Number(r.min_qty), r.cost]))

  await db.query('delete from price_tiers where price_item_id = $1', [itemId])
  for (const t of tiers) {
    await db.query(
      'insert into price_tiers (price_item_id, min_qty, price, cost) values ($1,$2,$3,$4)',
      [itemId, t.min_qty, t.price, cost.get(t.min_qty) ?? null],
    )
  }
}
