import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { freshDb, rows, one, newClient, newOrder, priceId } from './helpers'

/**
 * Повтор заказа. Роут копирует из старого заказа только price_item_id и qty,
 * а дальше зовёт тот же replaceItems, что и обычное создание, — значит цены
 * берутся из прайса заново, а скидку замораживает триггер по сегодняшнему
 * уровню клиента.
 *
 * Ровно это здесь и проверяется: повтор обязан быть актуальным, а исходный
 * заказ — не сдвинуться ни на сум.
 */
describe('Повтор заказа: цены и скидка берутся сегодняшние', () => {
  let ctx: Awaited<ReturnType<typeof freshDb>>
  const db = () => ctx.db
  beforeAll(async () => { ctx = await freshDb() })
  afterAll(async () => { await ctx.close() })

  /** То, что делает роут: те же позиции и количества, новый срок. */
  const repeatOf = async (orderId: number, clientId: number, deadline: string) => {
    const old = await rows(db(),
      'select price_item_id, qty from order_items where order_id = $1 order by sort, id',
      [orderId])
    const items = old
      .filter(r => r.price_item_id !== null)
      .map(r => ({ priceItemId: Number(r.price_item_id), qty: Number(r.qty), price: null }))
    return { made: await newOrder(db(), clientId, deadline, items), skipped: old.length - items.length }
  }

  it('повтор считается по новой цене, исходный заказ не меняется', async () => {
    const client = await newClient(db(), { name: 'ООО «Повтор»' })
    const cards = await priceId(db(), 'Визитки 90×50, 4+4')

    const first = await newOrder(db(), client, '2026-03-01', [
      { priceItemId: cards, qty: 1000, price: null },
    ])
    const firstTotal = Number((await one(db(), 'select total from order_totals where id = $1', [first.id])).total)

    // Прайс подорожал: и розница, и тираж на 1000.
    await db().query('update price_items set price = price * 2 where id = $1', [cards])
    await db().query('update price_tiers set price = price * 2 where price_item_id = $1', [cards])

    const { made: second } = await repeatOf(first.id, client, '2026-06-01')

    expect(Number((await one(db(), 'select total from order_totals where id = $1', [second.id])).total))
      .toBe(firstTotal * 2)
    // Старый заказ живёт своими снапшотами — правка прайса его не касается.
    expect(Number((await one(db(), 'select total from order_totals where id = $1', [first.id])).total))
      .toBe(firstTotal)
  })

  it('повтор замораживает сегодняшнюю скидку, а не скидку исходного заказа', async () => {
    const client = await newClient(db(), { name: 'ООО «Скидка выросла»' })
    const flyer = await priceId(db(), 'Листовка A5, 4+4')

    const first = await newOrder(db(), client, '2026-03-01', [
      { priceItemId: flyer, qty: 500, price: null },
    ])
    expect((await one(db(), 'select discount_percent from orders where id = $1', [first.id])).discount_percent).toBe(1)

    await db().query('update clients set manual_discount = 10 where id = $1', [client])
    const { made: second } = await repeatOf(first.id, client, '2026-06-01')

    expect((await one(db(), 'select discount_percent from orders where id = $1', [second.id])).discount_percent).toBe(10)
    // Исходный остаётся с единицей: скидка в заказе заморожена навсегда.
    expect((await one(db(), 'select discount_percent from orders where id = $1', [first.id])).discount_percent).toBe(1)
  })

  it('позицию, убранную из прайса, повторять не из чего — её пропускают', async () => {
    const client = await newClient(db(), { name: 'ООО «Услуги нет»' })
    const folder = await priceId(db(), 'Папка A4 с карманом')
    const emboss = await priceId(db(), 'Тиснение фольгой')

    const first = await newOrder(db(), client, '2026-03-01', [
      { priceItemId: folder, qty: 100, price: null },
      { priceItemId: emboss, qty: 100, price: null },
    ])

    // Услугу удалили насовсем: on delete set null обнуляет ссылку,
    // но снапшот названия и цены в старом заказе остаётся на месте.
    await db().query('delete from price_items where id = $1', [emboss])
    const kept = await rows(db(),
      'select name_snapshot, price_item_id from order_items where order_id = $1 order by sort', [first.id])
    expect(kept).toHaveLength(2)
    expect(kept.find(r => r.price_item_id === null)!.name_snapshot).toBe('Тиснение фольгой')

    const { made: second, skipped } = await repeatOf(first.id, client, '2026-06-01')
    expect(skipped).toBe(1)
    expect(await rows(db(), 'select id from order_items where order_id = $1', [second.id])).toHaveLength(1)
  })
})
