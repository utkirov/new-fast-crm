import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { freshDb, rows, one, newClient, newOrder, priceId } from './helpers'
import { replaceItems } from '../server/utils/order-items'

describe('Фаза 1, сценарии 4–11: клиент, скидка, состав, статусы', () => {
  let ctx: Awaited<ReturnType<typeof freshDb>>
  const db = () => ctx.db
  beforeAll(async () => { ctx = await freshDb() })
  afterAll(async () => { await ctx.close() })

  it('4: у нового клиента без индивидуальной скидки действующая скидка 0% — 1% теперь копится бонусом', async () => {
    const id = await newClient(db(), { name: 'ООО «Первый»' })
    expect((await one(db(), 'select client_discount($1) d', [id])).d).toBe(0)
    expect(Number((await one(db(), 'select accumulated a from client_stats where id = $1', [id])).a)).toBe(0)
  })

  it('5: заказ фиксирует скидку 0 и получает номер вида INS-ГГГГ-0001', async () => {
    const client = await newClient(db(), { name: 'ООО «Второй»' })
    const { id, number } = await newOrder(db(), client, '2026-12-31')
    const year = String((await one(db(), 'select app_today()::text d')).d).slice(0, 4)
    expect(number).toMatch(new RegExp(`^INS-${year}-\\d{4}$`))
    expect((await one(db(), 'select discount_percent p from orders where id = $1', [id])).p).toBe(0)
  })

  it('6: правку discount_percent существующего заказа отклоняет база', async () => {
    const client = await newClient(db(), { name: 'ООО «Третий»' })
    const { id } = await newOrder(db(), client, '2026-12-31')
    await expect(
      db().query('update orders set discount_percent = 50 where id = $1', [id]),
    ).rejects.toThrow(/зафиксирована/)
  })

  it('6-бис: клиента у заказа сменить нельзя', async () => {
    const a = await newClient(db(), { name: 'ООО «А»' })
    const b = await newClient(db(), { name: 'ООО «Б»' })
    const { id } = await newOrder(db(), a, '2026-12-31')
    await expect(
      db().query('update orders set client_id = $2 where id = $1', [id, b]),
    ).rejects.toThrow(/Клиент заказа не меняется/)
  })

  it('7: индивидуальная скидка действует на новые заказы, старые не трогает', async () => {
    const client = await newClient(db(), { name: 'ООО «Четвёртый»' })
    const before = await newOrder(db(), client, '2026-12-31')

    await db().query('update clients set manual_discount = 10 where id = $1', [client])
    expect((await one(db(), 'select client_discount($1) d', [client])).d).toBe(10)

    const after = await newOrder(db(), client, '2026-12-31')
    expect((await one(db(), 'select discount_percent p from orders where id = $1', [after.id])).p).toBe(10)
    expect((await one(db(), 'select discount_percent p from orders where id = $1', [before.id])).p).toBe(0)
  })

  it('8: правка цены в позиции поднимает метку отклонения, снапшот прайса цел', async () => {
    const client = await newClient(db(), { name: 'ООО «Пятый»' })
    const cards = await priceId(db(), 'Визитки 90×50, 4+4')
    const { id } = await newOrder(db(), client, '2026-12-31', [
      { priceItemId: cards, qty: 1000, price: 420 },
    ])
    // Цена прайса для этого количества берётся из price_for: у визиток есть
    // тиражи, и на 1000 штук прайсовой будет цена тиража, а не розница.
    const listed = Number((await one(db(), 'select price_for($1, 1000) p', [cards])).p)
    const item = await one(db(), 'select * from order_items where order_id = $1', [id])
    expect(item.price_changed).toBe(true)
    expect(Number(item.list_price)).toBe(listed)
    expect(Number(item.price)).toBe(420)
    expect(Number(item.sum)).toBe(420_000)
    expect(item.name_snapshot).toBe('Визитки 90×50, 4+4')
  })

  it('8-бис: цена из прайса без правки отклонением не считается', async () => {
    const client = await newClient(db(), { name: 'ООО «Шестой»' })
    const cards = await priceId(db(), 'Визитки 90×50, 4+4')
    const { id } = await newOrder(db(), client, '2026-12-31', [
      { priceItemId: cards, qty: 100, price: null },
    ])
    const item = await one(db(), 'select * from order_items where order_id = $1', [id])
    expect(item.price_changed).toBe(false)
  })

  it('9: правка прайса не меняет суммы уже созданных заказов', async () => {
    const client = await newClient(db(), { name: 'ООО «Седьмой»' })
    const cards = await priceId(db(), 'Визитки 90×50, 4+4')
    const { id } = await newOrder(db(), client, '2026-12-31', [
      { priceItemId: cards, qty: 1000, price: null },
    ])
    const before = await one(db(), 'select subtotal, total from order_totals where id = $1', [id])

    await db().query('update price_items set price = 900 where id = $1', [cards])
    const after = await one(db(), 'select subtotal, total from order_totals where id = $1', [id])
    expect(after).toEqual(before)

    // А новая позиция берёт уже новую цену прайса.
    const next = await newOrder(db(), client, '2026-12-31', [{ priceItemId: cards, qty: 1, price: null }])
    expect(Number((await one(db(), 'select list_price l from order_items where order_id = $1', [next.id])).l)).toBe(900)
    await db().query('update price_items set price = 500 where id = $1', [cards])
  })

  it('10: просрочка считается от ташкентского «сегодня», выданный заказ не просрочен', async () => {
    const client = await newClient(db(), { name: 'ООО «Восьмой»' })
    const yesterday = String((await one(db(), 'select (app_today() - 1)::text d')).d)
    const nextWeek = String((await one(db(), 'select (app_today() + 7)::text d')).d)
    const late = await newOrder(db(), client, yesterday)
    const soon = await newOrder(db(), client, nextWeek)

    await db().query('update orders set status = 20 where id = $1', [late.id])
    const overdue = await rows(db(),
      'select id from orders where deadline < app_today() and status < 40 and id in ($1, $2)',
      [late.id, soon.id])
    expect(overdue.map(r => Number(r.id))).toEqual([late.id])

    // Довели до «Выдан» — из просрочки уходит, хотя срок в прошлом.
    for (const s of [30, 40]) await db().query('update orders set status = $2 where id = $1', [late.id, s])
    const still = await rows(db(),
      'select id from orders where deadline < app_today() and status < 40 and id = $1', [late.id])
    expect(still).toHaveLength(0)
  })

  it('11: перевод статуса через ступень отклоняет база', async () => {
    const client = await newClient(db(), { name: 'ООО «Девятый»' })
    const { id } = await newOrder(db(), client, '2026-12-31')
    await expect(
      db().query('update orders set status = 40 where id = $1', [id]),
    ).rejects.toThrow(/только на один шаг/)
    await db().query('update orders set status = 20 where id = $1', [id])
    expect((await one(db(), 'select status s from orders where id = $1', [id])).s).toBe(20)
  })

  it('состав заказа переписывается целиком и пересчитывает итог', async () => {
    // Индивидуальная скидка — иначе округление total не от чего проверять:
    // база больше не даёт 1% сама, порог в discount_tiers теперь нулевой.
    const client = await newClient(db(), { name: 'ООО «Десятый»', manual_discount: 1 })
    const cards = await priceId(db(), 'Визитки 90×50, 4+4')
    const banner = await priceId(db(), 'Широкоформат, баннер')
    const { id } = await newOrder(db(), client, '2026-12-31', [{ priceItemId: cards, qty: 100, price: null }])

    await replaceItems(db(), id, [
      { priceItemId: banner, qty: 12.5, price: null },
      { priceItemId: cards, qty: 200, price: null },
    ])
    const items = await rows(db(), 'select * from order_items where order_id = $1 order by sort, id', [id])
    expect(items.map(i => i.name_snapshot)).toEqual(['Широкоформат, баннер', 'Визитки 90×50, 4+4'])

    const t = await one(db(), 'select subtotal, total from order_totals where id = $1', [id])
    const byRow = items.reduce((s, i) => s + Number(i.sum), 0)
    expect(Number(t.subtotal)).toBe(byRow)
    // Скидка 1%: округление на уровне итога договора.
    expect(Number(t.total)).toBe(Math.round(byRow * 0.99))
  })
})
