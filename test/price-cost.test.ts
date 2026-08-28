import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import ExcelJS from 'exceljs'
import { freshDb, one, rows } from './helpers'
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
})
