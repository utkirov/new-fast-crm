import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { freshDb, one, rows, newClient, newOrder, priceId } from './helpers'
import { listPriceFor } from '../app/utils/order'

/**
 * Цена за единицу зависит от количества: берётся самый большой подходящий
 * тираж, а при отсутствии тиражей — розница. Одна функция price_for на всё
 * приложение, чтобы прайс и состав заказа не разошлись.
 */
describe('Прайс: тиражи и розница', () => {
  let ctx: Awaited<ReturnType<typeof freshDb>>
  const db = () => ctx.db
  const priceFor = async (item: number, qty: number) =>
    Number((await one(db(), 'select price_for($1, $2) p', [item, qty])).p)

  beforeAll(async () => { ctx = await freshDb() })
  afterAll(async () => { await ctx.close() })

  it('берётся самый большой тираж, который не превышает количество', async () => {
    // Визитки: розница 500, тиражи 100→500, 500→420, 1000→360
    const cards = await priceId(db(), 'Визитки 90×50, 4+4')
    expect(await priceFor(cards, 100)).toBe(500)
    expect(await priceFor(cards, 499)).toBe(500)
    expect(await priceFor(cards, 500)).toBe(420)
    expect(await priceFor(cards, 999)).toBe(420)
    expect(await priceFor(cards, 1000)).toBe(360)
    expect(await priceFor(cards, 5000)).toBe(360)
  })

  it('количество меньше самого маленького тиража — цена розничная', async () => {
    const cards = await priceId(db(), 'Визитки 90×50, 4+4')
    expect(await priceFor(cards, 1)).toBe(500)
    expect(await priceFor(cards, 99)).toBe(500)
  })

  it('без тиражей всегда розница, сколько ни закажи', async () => {
    const folder = await priceId(db(), 'Папка A4 с карманом')
    expect(await rows(db(), 'select 1 from price_tiers where price_item_id = $1', [folder])).toHaveLength(0)
    expect(await priceFor(folder, 1)).toBe(9500)
    expect(await priceFor(folder, 10_000)).toBe(9500)
  })

  it('дробное количество тоже попадает в тираж', async () => {
    // Баннер: розница 87 500, тиражи 10→87 500, 50→79 000
    const banner = await priceId(db(), 'Широкоформат, баннер')
    expect(await priceFor(banner, 12.5)).toBe(87_500)
    expect(await priceFor(banner, 49.999)).toBe(87_500)
    expect(await priceFor(banner, 50)).toBe(79_000)
  })

  it('в заказ снапшотом попадает цена тиража, а не розница', async () => {
    const client = await newClient(db(), { name: 'ООО «Тираж»' })
    const cards = await priceId(db(), 'Визитки 90×50, 4+4')
    const { id } = await newOrder(db(), client, '2026-12-31', [
      { priceItemId: cards, qty: 1000, price: null },
    ])
    const item = await one(db(), 'select * from order_items where order_id = $1', [id])
    expect(Number(item.list_price)).toBe(360)
    expect(Number(item.price)).toBe(360)
    expect(item.price_changed).toBe(false)
    expect(Number(item.sum)).toBe(360_000)
  })

  it('ручная цена всё так же считается отклонением — от цены тиража', async () => {
    const client = await newClient(db(), { name: 'ООО «Ручная»' })
    const cards = await priceId(db(), 'Визитки 90×50, 4+4')
    const { id } = await newOrder(db(), client, '2026-12-31', [
      { priceItemId: cards, qty: 1000, price: 400 },
    ])
    const item = await one(db(), 'select * from order_items where order_id = $1', [id])
    expect(Number(item.list_price)).toBe(360)
    expect(Number(item.price)).toBe(400)
    expect(item.price_changed).toBe(true)
  })
})

/** Клиентский расчёт обязан совпадать с SQL — иначе метка отклонения врёт. */
describe('listPriceFor повторяет price_for', () => {
  const cards = {
    price: 500,
    tiers: [{ min_qty: 100, price: 500 }, { min_qty: 500, price: 420 }, { min_qty: 1000, price: 360 }],
  }
  const plain = { price: 9500, tiers: [] }

  it('совпадает с базой на тех же количествах', () => {
    expect(listPriceFor(cards, 1)).toBe(500)
    expect(listPriceFor(cards, 99)).toBe(500)
    expect(listPriceFor(cards, 100)).toBe(500)
    expect(listPriceFor(cards, 500)).toBe(420)
    expect(listPriceFor(cards, 999)).toBe(420)
    expect(listPriceFor(cards, 1000)).toBe(360)
    expect(listPriceFor(cards, 5000)).toBe(360)
  })

  it('без тиражей и на мусорном количестве отдаёт розницу', () => {
    expect(listPriceFor(plain, 10_000)).toBe(9500)
    expect(listPriceFor(cards, '')).toBe(500)
    expect(listPriceFor(cards, 'abc')).toBe(500)
  })

  it('позиции нет — цены нет', () => {
    expect(listPriceFor(undefined, 100)).toBeNull()
  })
})
