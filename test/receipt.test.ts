import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import * as fontkit from 'fontkit'
import { freshDb, newClient, newOrder, priceId } from './helpers'
import { receiptDoc, buildReceipt, type ReceiptData } from '../server/pdf/receipt'
import { receiptData } from '../server/pdf/receipt-data'
import { fontsFromDisk } from '../server/pdf/fonts-fs'
import { T } from '../server/pdf/i18n'

/** Все строки, которые попадут в документ, — из любого места определения. */
function strings(node: unknown, out: string[] = []): string[] {
  if (typeof node === 'string') out.push(node)
  else if (Array.isArray(node)) node.forEach(n => strings(n, out))
  else if (node && typeof node === 'object') Object.values(node).forEach(n => strings(n, out))
  return out
}

describe('Фаза 1, сценарии 12–14: чек', () => {
  let ctx: Awaited<ReturnType<typeof freshDb>>
  let orderId = 0

  beforeAll(async () => {
    ctx = await freshDb()
    const client = await newClient(ctx.db, { name: 'Alisher Karimov', type: 'person', lang: 'uz', phone: '+998 90 000-00-00' })
    const banner = await priceId(ctx.db, 'Широкоформат, баннер')
    const cards = await priceId(ctx.db, 'Визитки 90×50, 4+4')
    const order = await newOrder(ctx.db, client, '2026-09-01', [
      { priceItemId: banner, qty: 12.5, price: null },
      { priceItemId: cards, qty: 1000, price: null },
    ])
    orderId = order.id
    // Расход и оплата: расход в чек попасть не должен, оплата — должна.
    await ctx.db.query(
      "insert into expenses (order_id, category, amount) values ($1,'paper',777777)", [orderId])
    await ctx.db.query(
      "insert into payments (order_id, amount, kind, method) values ($1,500000,'prepay','cash')", [orderId])
  })
  afterAll(async () => { await ctx.close() })

  it('сценарий 12: язык чека берётся у клиента, расходов в документе нет', async () => {
    const data = (await receiptData(ctx.db, orderId))!
    expect(data.lang).toBe('uz')

    const printed = strings(receiptDoc(data)).join('\n')
    expect(printed).toContain(T.uz.total)          // Toʻlovga
    expect(printed).toContain(T.uz.deadline)
    expect(printed).not.toContain(T.ru.total)

    // Ни поля расхода, ни его суммы: order_finance_public их не отдаёт.
    expect(Object.keys(data)).not.toContain('spent')
    expect(Object.keys(data)).not.toContain('profit')
    expect(Object.keys(data)).not.toContain('margin')
    expect(printed).not.toContain('777 777')
  })

  it('сценарий 13: два скачивания дают один и тот же порядок позиций', async () => {
    const a = (await receiptData(ctx.db, orderId))!
    const b = (await receiptData(ctx.db, orderId))!
    expect(b.items.map(i => i.name)).toEqual(a.items.map(i => i.name))
    expect(a.items[0]!.name).toBe('Широкоформат, баннер')
  })

  it('сценарий 17 (заранее): сумма показанных строк сходится с subtotal', async () => {
    const d = (await receiptData(ctx.db, orderId))!
    const byRow = d.items.reduce((s, i) => s + Number(i.sum), 0)
    expect(byRow).toBe(Number(d.subtotal))
    expect(Number(d.items[0]!.sum)).toBe(Math.round(12.5 * 87500))
  })

  it('собирается настоящий PDF', async () => {
    const d = (await receiptData(ctx.db, orderId))!
    const pdf = await buildReceipt(d, fontsFromDisk())
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
    expect(pdf.length).toBeGreaterThan(10_000)
  })

  it('сценарий 14: каждое встраиваемое начертание покрывает все строки чека', async () => {
    const sample: ReceiptData = {
      number: 'INS-2026-0001', date: '2026-08-24', deadline: '2026-09-01',
      clientName: 'Alisher Karimov', clientPhone: '+998 90 000-00-00', lang: 'uz',
      items: [{ name: 'Широкоформат, баннер', unit: 'м²', qty: 12.5, price: 87500, sum: 1093750 }],
      subtotal: 1093750, discountPercent: 1, total: 1082813, paid: 500000, bonusRedeemed: 0, due: 582813,
    }
    const all = [
      ...strings(receiptDoc(sample)),
      ...strings(receiptDoc({ ...sample, lang: 'ru' })),
      ...Object.values(T.ru), ...Object.values(T.uz),
    ].join('')

    const missing: string[] = []
    for (const [file, data] of Object.entries(fontsFromDisk())) {
      const font = fontkit.create(Buffer.from(data)) as any
      for (const g of font.layout(all).glyphs) {
        if (g.id === 0) missing.push(`${file}: U+${g.codePoints.map((c: number) => c.toString(16).toUpperCase()).join(' ')}`)
      }
    }
    expect(missing).toEqual([])
  })

  /**
   * Цвет в чеке работает, а не украшает: зелёным помечен итог, красным —
   * непогашенный остаток. Проверяем оба, потому что перепутанные местами
   * они врут клиенту ровно наоборот.
   */
  it('итог зелёный, а остаток красный только когда он есть', () => {
    const base: ReceiptData = {
      number: 'INS-2026-0001', date: '2026-05-14', deadline: '2026-05-20',
      clientName: 'ООО «Пример»', lang: 'ru',
      items: [{ name: 'Визитки', unit: 'шт', qty: 100, price: 500, sum: 50000 }],
      subtotal: 50000, discountPercent: 1, total: 49500, paid: 0, bonusRedeemed: 0, due: 49500,
    }
    const colors = (d: unknown, out: string[] = []): string[] => {
      if (Array.isArray(d)) d.forEach(n => colors(n, out))
      else if (d && typeof d === 'object') {
        const o = d as Record<string, unknown>
        if (typeof o.color === 'string') out.push(o.color)
        if (typeof o.fillColor === 'string') out.push(o.fillColor)
        Object.values(o).forEach(n => colors(n, out))
      }
      return out
    }

    const withDebt = colors(receiptDoc(base))
    expect(withDebt).toContain('#088666')   // зелёный акцент есть
    expect(withDebt).toContain('#c9431c')   // остаток горит

    const settled = colors(receiptDoc({ ...base, paid: 49500, due: 0 }))
    expect(settled).toContain('#088666')
    expect(settled).not.toContain('#c9431c') // долга нет — и красного нет
  })

  /**
   * Списанный бонус — не финансовая тайна вроде расхода: клиент сам его
   * потратил и должен увидеть, куда делась часть суммы. Строка появляется
   * только когда бонус действительно списан — иначе документ сообщал бы
   * «списано 0 сум» на девяти заказах из десяти, где бонусом не платили.
   */
  it('списанный бонус виден в чеке, а без него строки нет', () => {
    const base: ReceiptData = {
      number: 'INS-2026-0002', date: '2026-05-14', deadline: '2026-05-20',
      clientName: 'ООО «Пример»', lang: 'ru',
      items: [{ name: 'Визитки', unit: 'шт', qty: 100, price: 500, sum: 50000 }],
      subtotal: 50000, discountPercent: 0, total: 50000, paid: 40000, bonusRedeemed: 5000, due: 5000,
    }
    const printed = strings(receiptDoc(base)).join('\n')
    expect(printed).toContain(T.ru.bonusRedeemed)
    expect(printed).toContain('5 000')

    const withoutBonus = strings(receiptDoc({ ...base, bonusRedeemed: 0, due: 10000 })).join('\n')
    expect(withoutBonus).not.toContain(T.ru.bonusRedeemed)
  })
})
