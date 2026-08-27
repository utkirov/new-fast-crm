import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { freshDb, rows, one, newClient, newOrder, priceId } from './helpers'

/** Тот же запрос, что отдаёт список должников в /api/clients. */
const debtors = (db: any) => rows(db, `
  select c.id, coalesce(sum(f.due), 0) as debt
    from clients c
    left join orders o on o.client_id = c.id
    left join order_finance_public f on f.id = o.id
   group by c.id
  having coalesce(sum(f.due), 0) > 0`)

describe('Фаза 2, сценарии 15–18: оплаты, расходы, накопление', () => {
  let ctx: Awaited<ReturnType<typeof freshDb>>
  const db = () => ctx.db
  beforeAll(async () => { ctx = await freshDb() })
  afterAll(async () => { await ctx.close() })

  it('15: полная оплата обнуляет остаток и убирает клиента из должников', async () => {
    const client = await newClient(db(), { name: 'ООО «Должник»' })
    const cards = await priceId(db(), 'Визитки 90×50, 4+4')
    const { id } = await newOrder(db(), client, '2026-12-31', [
      { priceItemId: cards, qty: 1000, price: null },
    ])

    const listed = Number((await one(db(), 'select price_for($1, 1000) p', [cards])).p)
    const total = Number((await one(db(), 'select total from order_finance where id = $1', [id])).total)
    expect(total).toBe(Math.round(listed * 1000 * 0.99))
    expect((await debtors(db())).map(r => Number(r.id))).toContain(client)

    // Платим частями: остаток должен уменьшаться, а не перескакивать в ноль.
    await db().query(
      "insert into payments (order_id, amount, kind, method) values ($1,$2,'prepay','cash')",
      [id, 200_000])
    expect(Number((await one(db(), 'select due from order_finance where id = $1', [id])).due))
      .toBe(total - 200_000)

    await db().query(
      "insert into payments (order_id, amount, kind, method) values ($1,$2,'postpay','transfer')",
      [id, total - 200_000])
    expect(Number((await one(db(), 'select due from order_finance where id = $1', [id])).due)).toBe(0)
    expect((await debtors(db())).map(r => Number(r.id))).not.toContain(client)
  })

  it('16: order_finance_public не содержит расхода, прибыли и маржи', async () => {
    const cols = await rows(db(), `
      select column_name from information_schema.columns
       where table_name = 'order_finance_public'`)
    const names = cols.map(c => c.column_name).sort()
    expect(names).toEqual(['due', 'id', 'paid', 'subtotal', 'total'])
  })

  it('17: сумма показанных строк сходится с subtotal при дробном количестве', async () => {
    const client = await newClient(db(), { name: 'ООО «Баннер»' })
    const banner = await priceId(db(), 'Широкоформат, баннер')
    const cards = await priceId(db(), 'Визитки 90×50, 4+4')
    const { id } = await newOrder(db(), client, '2026-12-31', [
      { priceItemId: banner, qty: 12.5, price: null },
      { priceItemId: cards, qty: 333, price: 777 },
    ])

    const items = await rows(db(), 'select sum from order_items where order_id = $1 order by sort', [id])
    const byRow = items.reduce((s, i) => s + Number(i.sum), 0)
    const f = await one(db(), 'select subtotal, total from order_finance where id = $1', [id])
    expect(byRow).toBe(Number(f.subtotal))
    expect(Number(items[0]!.sum)).toBe(Math.round(12.5 * 87_500))
    expect(Number(items[1]!.sum)).toBe(333 * 777)
  })

  it('расходы уменьшают прибыль, маржа считается от суммы договора', async () => {
    const client = await newClient(db(), { name: 'ООО «Маржа»' })
    const cards = await priceId(db(), 'Визитки 90×50, 4+4')
    const { id } = await newOrder(db(), client, '2026-12-31', [
      { priceItemId: cards, qty: 1000, price: 1000 },
    ])
    const total = Math.round(1_000_000 * 0.99)

    await db().query(
      "insert into expenses (order_id, category, amount) values ($1,'paper',300000), ($1,'ink',100000)",
      [id])
    const f = await one(db(), 'select spent, profit, margin from order_finance where id = $1', [id])
    expect(Number(f.spent)).toBe(400_000)
    expect(Number(f.profit)).toBe(total - 400_000)
    expect(Number(f.margin)).toBeCloseTo((total - 400_000) / total, 4)
  })

  it('18: накопление растёт от оплат, но скидка в старых заказах не меняется', async () => {
    // Порог, до которого клиент дорастёт оплатами: механизм уровней работает с фазы 1.
    await db().query('insert into discount_tiers (min_amount, percent) values (1000000, 5)')

    const client = await newClient(db(), { name: 'ООО «Растущий»' })
    const cards = await priceId(db(), 'Визитки 90×50, 4+4')
    const old = await newOrder(db(), client, '2026-12-31', [
      { priceItemId: cards, qty: 4000, price: 500 },
    ])
    expect((await one(db(), 'select discount_percent p from orders where id = $1', [old.id])).p).toBe(1)

    await db().query(
      "insert into payments (order_id, amount, kind, method) values ($1,1500000,'prepay','transfer')",
      [old.id])

    const acc = Number((await one(db(), 'select accumulated a from client_stats where id = $1', [client])).a)
    expect(acc).toBe(1_500_000)
    expect((await one(db(), 'select client_discount($1) d', [client])).d).toBe(5)

    const fresh = await newOrder(db(), client, '2026-12-31', [{ priceItemId: cards, qty: 10, price: null }])
    expect((await one(db(), 'select discount_percent p from orders where id = $1', [fresh.id])).p).toBe(5)
    expect((await one(db(), 'select discount_percent p from orders where id = $1', [old.id])).p).toBe(1)

    await db().query('delete from discount_tiers where min_amount = 1000000')
  })

  it('оплата и расход строго положительные', async () => {
    const client = await newClient(db(), { name: 'ООО «Ноль»' })
    const { id } = await newOrder(db(), client, '2026-12-31')
    await expect(
      db().query("insert into payments (order_id, amount, kind, method) values ($1,0,'prepay','cash')", [id]),
    ).rejects.toThrow()
    await expect(
      db().query("insert into expenses (order_id, category, amount) values ($1,'paper',-5)", [id]),
    ).rejects.toThrow()
  })
})
