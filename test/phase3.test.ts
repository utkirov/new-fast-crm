import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import ExcelJS from 'exceljs'
import { freshDb, rows, one, newClient, newOrder, priceId } from './helpers'
import { summaryReport, clientsReport, deviationsReport, referralsReport, resolvePeriod } from '../server/reports/queries'
import { buildWorkbook } from '../server/reports/workbook'
import { audit } from '../server/utils/audit'
import type { SessionUser } from '../shared/types'

const DIRECTOR: SessionUser = { id: 1, login: 'director', name: 'Демо-директор', role: 'director' }

describe('Фаза 3, сценарий 19 и отчёты', () => {
  let ctx: Awaited<ReturnType<typeof freshDb>>
  const db = () => ctx.db
  let period: { from: string, to: string }

  beforeAll(async () => {
    ctx = await freshDb()
    period = await resolvePeriod(db(), {})
  })
  afterAll(async () => { await ctx.close() })

  it('19: новый уровень действует на новые заказы, старые остаются со своей скидкой', async () => {
    const client = await newClient(db(), { name: 'ООО «Крупный»' })
    const cards = await priceId(db(), 'Визитки 90×50, 4+4')

    const old = await newOrder(db(), client, '2026-12-31', [
      { priceItemId: cards, qty: 1000, price: null },
    ])
    expect((await one(db(), 'select discount_percent p from orders where id = $1', [old.id])).p).toBe(0)

    // Клиент дорастает до 15 млн фактическими оплатами.
    await db().query(
      "insert into payments (order_id, amount, kind, method) values ($1,16000000,'prepay','transfer')",
      [old.id])
    await db().query('insert into discount_tiers (min_amount, percent) values (15000000, 3)')

    expect(Number((await one(db(), 'select accumulated a from client_stats where id = $1', [client])).a))
      .toBe(16_000_000)
    expect((await one(db(), 'select client_discount($1) d', [client])).d).toBe(3)

    const fresh = await newOrder(db(), client, '2026-12-31', [{ priceItemId: cards, qty: 10, price: null }])
    expect((await one(db(), 'select discount_percent p from orders where id = $1', [fresh.id])).p).toBe(3)
    // old создан до появления уровня 3% — его скидка заморожена на нуле,
    // а не на скидке, которая начала действовать уже после его создания.
    expect((await one(db(), 'select discount_percent p from orders where id = $1', [old.id])).p).toBe(0)
  })

  it('индивидуальная скидка перебивает уровень в любую сторону', async () => {
    const client = await newClient(db(), { name: 'ООО «Особый»', start_amount: 20_000_000 })
    expect((await one(db(), 'select client_discount($1) d', [client])).d).toBe(3)

    await db().query('update clients set manual_discount = 0 where id = $1', [client])
    expect((await one(db(), 'select client_discount($1) d', [client])).d).toBe(0)
  })

  it('сводка разводит заказы и движение денег', async () => {
    const client = await newClient(db(), { name: 'ООО «Сводка»' })
    const cards = await priceId(db(), 'Визитки 90×50, 4+4')
    const { id } = await newOrder(db(), client, '2026-12-31', [
      { priceItemId: cards, qty: 100, price: 1000 },
    ])
    await db().query(
      "insert into expenses (order_id, category, amount) values ($1,'paper',30000)", [id])

    const s = await summaryReport(db(), period.from, period.to)
    expect(Number(s.orders_count)).toBeGreaterThan(0)
    // Прибыль по заказам периода = сумма договоров минус расходы по ним.
    expect(Number(s.profit)).toBe(Number(s.revenue) - Number(s.spent))
    expect(Number(s.spent_out)).toBeGreaterThanOrEqual(30_000)
    expect(s.expenses_by_category.some(c => c.code === 'paper')).toBe(true)

    // Средний чек — просто revenue / orders_count, округлённый.
    expect(s.avg_order).toBe(Math.round(Number(s.revenue) / Number(s.orders_count)))

    // Динамика по дням — та же выручка, что и revenue, просто разложенная
    // по датам: сумма по всем дням периода обязана сойтись день в день.
    expect(s.trend.length).toBeGreaterThan(0)
    const trendTotal = s.trend.reduce((acc, d) => acc + Number(d.revenue), 0)
    expect(trendTotal).toBe(Number(s.revenue))

    // По категориям — тоже полное разбиение, но от суммы позиций (subtotal),
    // а не от суммы договоров: категория не знает о скидке заказа.
    const byCategoryTotal = s.by_category.reduce((acc, c) => acc + Number(c.revenue), 0)
    expect(byCategoryTotal).toBe(Number(s.subtotal))

    // По статусам — количество заказов партиционируется без остатка.
    const byStatusTotal = s.by_status.reduce((acc, st) => acc + st.orders_count, 0)
    expect(byStatusTotal).toBe(Number(s.orders_count))

    // Топ услуг — есть хотя бы одна строка, отсортированная по убыванию.
    expect(s.top_services.length).toBeGreaterThan(0)
    expect(Number(s.top_services[0]!.revenue)).toBeGreaterThan(0)
  })

  it('отчёт по клиентам сходится с дебиторкой', async () => {
    const list = await clientsReport(db(), period.from, period.to)
    expect(list.length).toBeGreaterThan(0)
    for (const r of list) {
      expect(Number(r.debt)).toBe(Number(r.revenue) - Number(r.paid))
    }

    const s = await summaryReport(db(), period.from, period.to)
    const debt = list.reduce((acc, r) => acc + Number(r.debt), 0)
    expect(debt).toBe(Number(s.debt))
  })

  it('отчёт по отклонениям берёт только правленые цены', async () => {
    const client = await newClient(db(), { name: 'ООО «Отклонение»' })
    const cards = await priceId(db(), 'Визитки 90×50, 4+4')
    await newOrder(db(), client, '2026-12-31', [
      { priceItemId: cards, qty: 200, price: 400 },   // прайс 500 — отклонение
      { priceItemId: cards, qty: 10, price: null },   // по прайсу — в отчёт не идёт
    ])

    const list = await deviationsReport(db(), period.from, period.to)
    const mine = list.filter(r => r.client_name === 'ООО «Отклонение»')
    expect(mine).toHaveLength(1)
    expect(Number(mine[0]!.diff_per_unit)).toBe(-100)
    expect(Number(mine[0]!.diff_total)).toBe(-20_000)
    expect(Number(mine[0]!.diff_share)).toBeCloseTo(-0.2, 4)
  })

  it('источники привлечения группируют клиентов по полю, а не по регистру', async () => {
    const fresh = await freshDb()
    const a = await newClient(fresh.db, { name: 'ООО «Иванов клиент»' })
    const b = await newClient(fresh.db, { name: 'ООО «Второй от Иванова»' })
    const noSource = await newClient(fresh.db, { name: 'ООО «Ниоткуда»', start_amount: 500 })
    await fresh.db.query("update clients set referred_by = 'Иванов' where id = $1", [a])
    // Другой регистр — сознательно другая строка: поле свободное, не справочник.
    await fresh.db.query("update clients set referred_by = 'иванов' where id = $1", [b])

    const list = await referralsReport(fresh.db)
    expect(list.find(r => r.source === 'Иванов')).toBeTruthy()
    expect(list.find(r => r.source === 'иванов')).toBeTruthy()
    // Пустое поле — своя строка с source: null, а не выброшено из отчёта.
    const empty = list.find(r => r.source === null)!
    expect(empty).toBeTruthy()
    expect(Number(empty.accumulated)).toBeGreaterThanOrEqual(500)
    expect(list.every(r => r.clients_count >= 1)).toBe(true)
    void noSource
    await fresh.close()
  })

  it('журнал пишет, кто и что сделал', async () => {
    await audit(db(), DIRECTOR, 'update', 'client', 7, 'Индивидуальная скидка: по уровню → 10%')
    const last = await one(db(), 'select * from audit_log order by id desc limit 1')
    expect(last.user_name).toBe('Демо-директор')
    expect(last.action).toBe('update')
    expect(last.entity).toBe('client')
    expect(last.summary).toContain('10%')
  })

  it('Excel собирается для всех отчётов и содержит числа, а не строки', async () => {
    for (const report of ['summary', 'clients', 'deviations', 'managers', 'referrals'] as const) {
      const buf = await buildWorkbook(db(), report, period.from, period.to)
      expect(buf.length).toBeGreaterThan(1000)

      const wb = new ExcelJS.Workbook()
      await wb.xlsx.load(buf as any)
      expect(wb.worksheets).toHaveLength(1)

      // Хотя бы одна денежная ячейка должна быть числом с денежным форматом.
      let moneyCells = 0
      wb.worksheets[0]!.eachRow(row => row.eachCell(cell => {
        if (cell.numFmt === '#,##0' && typeof cell.value === 'number') moneyCells++
      }))
      expect(moneyCells).toBeGreaterThan(0)
    }
  })
})
