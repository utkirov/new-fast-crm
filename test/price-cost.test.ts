import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import ExcelJS from 'exceljs'
import { freshDb, one, rows, newClient, newOrder } from './helpers'
import { parseCatalog, importCatalog } from '../server/db/import-price'
import { replaceTiers } from '../server/utils/price-tiers'

/**
 * Прайс подрядчика: в файле стоит закупочная цена, продаём с наценкой.
 *
 * Файл заказчика лежит вне репозитория, поэтому разбор проверяется на
 * маленькой копии его раскладки: лист — семейство, внутри блоки, каждый
 * начинается строкой со словом «№».
 */
async function fixture(dir: string) {
  const wb = new ExcelJS.Workbook()
  const head = ['№', 'Название продукта\n(Mahsulot nomi)', 'Размер', 'Количество', 'Цена за 1 штуку']

  const packs = wb.addWorksheet(' Пакеты ')
  packs.addRow([])
  packs.addRow(head)
  packs.addRow([1, 'Пакет  A5\npaket A5', '', 100, 9000])
  packs.addRow([2, 'Пакет  A5\npaket A5', '', 1000, 5040])
  packs.addRow([])
  packs.addRow(head)
  packs.addRow([1, 'Пакет A4\npaket A4', '', 100, 11000])
  packs.addRow([2, 'Пакет A4\npaket A4', '', 1000, 7000])

  // Позиция, которую подрядчик ещё не оценил: нули по всей сетке.
  const services = wb.addWorksheet('Услуги')
  services.addRow(head)
  services.addRow([1, 'Печать A2', '', 100, 0])
  services.addRow([2, 'Печать A2', '', 500, 0])

  const file = join(dir, 'narhlar.xlsx')
  await wb.xlsx.writeFile(file)
  return file
}

describe('Прайс подрядчика: закупка, наценка, расход', () => {
  let ctx: Awaited<ReturnType<typeof freshDb>>
  let dir = ''
  const db = () => ctx.db
  const itemId = async (name: string) =>
    Number((await one(db(), 'select id from price_items where name = $1', [name])).id)

  beforeAll(async () => {
    ctx = await freshDb()
    dir = mkdtempSync(join(tmpdir(), 'insaff-xlsx-'))
    await importCatalog(db(), await parseCatalog(await fixture(dir)))
  })
  afterAll(async () => {
    await ctx.close()
    rmSync(dir, { recursive: true, force: true })
  })

  it('лист становится группой, блок — позицией, двуязычное имя обрезается до русского', async () => {
    const groups = await rows(db(), `select name from price_groups where name in ('Пакеты','Услуги') order by name`)
    expect(groups.map(g => g.name)).toEqual(['Пакеты', 'Услуги'])
    // Двойные пробелы из файла схлопнуты, узбекская строка отброшена.
    expect(await itemId('Пакет A5')).toBeGreaterThan(0)
  })

  it('цена продажи — закупка с наценкой в полтора раза, в каждом тираже', async () => {
    const id = await itemId('Пакет A5')
    const tiers = await rows(db(),
      'select min_qty, cost, price from price_tiers where price_item_id = $1 order by min_qty', [id])
    expect(tiers.map(t => [Number(t.min_qty), Number(t.cost), Number(t.price)])).toEqual([
      [100, 9000, 13500],
      [1000, 5040, 7560],
    ])
  })

  it('розница — самый маленький тираж: она подставится, если заказали меньше сетки', async () => {
    const item = await one(db(), 'select cost, price from price_items where name = $1', ['Пакет A5'])
    expect(Number(item.cost)).toBe(9000)
    expect(Number(item.price)).toBe(13500)
  })

  it('cost_for повторяет price_for по тем же ступеням', async () => {
    const id = await itemId('Пакет A5')
    const at = async (qty: number) =>
      await one(db(), 'select price_for($1,$2) p, cost_for($1,$2) c', [id, qty])

    for (const [qty, cost, price] of [[50, 9000, 13500], [100, 9000, 13500], [999, 9000, 13500], [1000, 5040, 7560], [9999, 5040, 7560]]) {
      const r = await at(qty!)
      expect([qty, Number(r.c), Number(r.p)]).toEqual([qty, cost, price])
    }
  })

  it('своя позиция закупочной цены не имеет — cost_for отдаёт null, а не ноль', async () => {
    const own = Number((await one(db(), `select id from price_items where cost is null limit 1`)).id)
    expect((await one(db(), 'select cost_for($1, 100) c', [own])).c).toBeNull()
  })

  it('позиция без единой цены заводится выключенной, а не с нулём в прайсе', async () => {
    const item = await one(db(), 'select active from price_items where name = $1', ['Печать A2'])
    expect(item.active).toBe(false)
  })

  it('повторная загрузка того же файла не плодит дубли', async () => {
    const before = await rows(db(), 'select count(*) n from price_items')
    await importCatalog(db(), await parseCatalog(await fixture(dir)))
    const after = await rows(db(), 'select count(*) n from price_items')
    expect(after[0].n).toBe(before[0].n)
  })

  /**
   * Регрессия: правка позиции в интерфейсе переписывает сетку целиком.
   * Без переноса закупки она обнулялась бы, и заказ показывал бы
   * стопроцентную прибыль после безобидного переименования услуги.
   */
  it('правка сетки в прайсе сохраняет закупочную цену тиража', async () => {
    const id = await itemId('Пакет A5')
    await replaceTiers(db(), id, [{ min_qty: 100, price: 14000 }, { min_qty: 1000, price: 7600 }])

    const tiers = await rows(db(),
      'select min_qty, cost, price from price_tiers where price_item_id = $1 order by min_qty', [id])
    expect(tiers.map(t => [Number(t.min_qty), Number(t.cost), Number(t.price)])).toEqual([
      [100, 9000, 14000],
      [1000, 5040, 7600],
    ])
  })

  it('новый тираж приходит без закупки — придумывать её неоткуда', async () => {
    const id = await itemId('Пакет A4')
    await replaceTiers(db(), id, [{ min_qty: 100, price: 16500 }, { min_qty: 300, price: 15000 }])
    const t = await one(db(), 'select cost from price_tiers where price_item_id = $1 and min_qty = 300', [id])
    expect(t.cost).toBeNull()
  })

  /**
   * Директор теперь правит закупку сам (переключатель «Аутсорс» в карточке),
   * а не только через файл подрядчика. Явный cost перебивает сохранённый —
   * без этого выключить аутсорс было бы нечем.
   */
  it('явно присланная закупка тиража перебивает прежнюю, а не сохраняет её', async () => {
    const id = await itemId('Пакет A5')
    await replaceTiers(db(), id, [{ min_qty: 100, price: 14000, cost: 8000 }])
    const t = await one(db(), 'select cost from price_tiers where price_item_id = $1 and min_qty = 100', [id])
    expect(Number(t.cost)).toBe(8000)
  })

  it('явный null закупки тиража выключает аутсорс, а не наследует старую цену', async () => {
    const id = await itemId('Пакет A5')
    await replaceTiers(db(), id, [{ min_qty: 100, price: 14000, cost: null }])
    const t = await one(db(), 'select cost from price_tiers where price_item_id = $1 and min_qty = 100', [id])
    expect(t.cost).toBeNull()
  })
})

/**
 * Аутсорс и закупка — с миграции 0009 два независимых факта: у своей
 * позиции тоже может быть себестоимость (бумага, краска), и в автоматический
 * расход по аутсорсу (POST /api/orders/:id/outsource) она попадать не должна.
 * Роут решает по price_items.is_outsource, а не по «cost is not null» —
 * здесь проверяется тот же SQL, что и в роуте.
 */
describe('Аутсорс — отдельный флаг, а не признак наличия закупки', () => {
  let ctx: Awaited<ReturnType<typeof freshDb>>
  const db = () => ctx.db
  beforeAll(async () => { ctx = await freshDb() })
  afterAll(async () => { await ctx.close() })

  const outsourceExpense = async (orderId: number) => {
    const { rows } = await db().query<{ amount: string | null, lines: number }>(
      `select sum(round(cost_for(i.price_item_id, i.qty) * i.qty)) as amount,
              count(*) filter (where cost_for(i.price_item_id, i.qty) is not null)::int as lines
         from order_items i
         join price_items p on p.id = i.price_item_id and p.is_outsource
        where i.order_id = $1`,
      [orderId],
    )
    return { amount: Number(rows[0]?.amount ?? 0), lines: Number(rows[0]?.lines ?? 0) }
  }

  it('своя себестоимость в расход по аутсорсу не попадает', async () => {
    const client = await newClient(db(), { name: 'ООО «Свои и чужие»' })

    const own = (await db().query<{ id: string }>(
      `insert into price_items (name, unit, price, cost, is_outsource)
       values ('Своя печать', 'шт', 1000, 400, false) returning id`,
    )).rows[0]!.id
    const outsourced = (await db().query<{ id: string }>(
      `insert into price_items (name, unit, price, cost, is_outsource)
       values ('Чужая печать', 'шт', 2000, 1200, true) returning id`,
    )).rows[0]!.id

    const order = await newOrder(db(), client, '2026-05-01', [
      { priceItemId: Number(own), qty: 10, price: null },
      { priceItemId: Number(outsourced), qty: 10, price: null },
    ])

    const { amount, lines } = await outsourceExpense(order.id)
    // Только чужая позиция: 1200 × 10 = 12 000. Свои 400 × 10 сюда не идут,
    // хотя себестоимость у них тоже задана.
    expect(amount).toBe(12000)
    expect(lines).toBe(1)
  })

  it('переключить позицию в «печатаем сами» — и расход по ней перестаёт считаться', async () => {
    const client = await newClient(db(), { name: 'ООО «Передумали»' })
    const item = (await db().query<{ id: string }>(
      `insert into price_items (name, unit, price, cost, is_outsource)
       values ('Была аутсорсом', 'шт', 1500, 900, true) returning id`,
    )).rows[0]!.id

    const order = await newOrder(db(), client, '2026-05-02', [
      { priceItemId: Number(item), qty: 5, price: null },
    ])
    expect((await outsourceExpense(order.id)).amount).toBe(4500)

    // Себестоимость остаётся записанной — меняется только флаг.
    await db().query('update price_items set is_outsource = false where id = $1', [item])
    expect((await outsourceExpense(order.id)).amount).toBe(0)
  })
})
