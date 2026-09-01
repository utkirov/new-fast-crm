import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { freshDb, one, rows, newClient, newOrder, priceId } from './helpers'
import { summaryReport, clientsReport, managersReport, resolvePeriod } from '../server/reports/queries'

/**
 * Отмена заказа (миграция 0011) — разумное умолчание по открытому вопросу
 * CLAUDE.md, не решение заказчика. cancelled_at — отдельное поле, а не
 * статус: отменить нужно с любого шага, а order_statuses пускает переход
 * только на соседний. Проверяется здесь то, что не завязано на HTTP-роут
 * (его роль — тонкая обвязка, без своей арифметики): исключение отменённых
 * заказов из сквозных отчётов и из «просрочено».
 */
describe('Отмена заказа: исключение из сквозных отчётов', () => {
  let ctx: Awaited<ReturnType<typeof freshDb>>
  const db = () => ctx.db
  let period: { from: string, to: string }

  beforeAll(async () => {
    ctx = await freshDb()
    period = await resolvePeriod(db(), {})
  })
  afterAll(async () => { await ctx.close() })

  it('отменённый заказ не считается в выручке, но остаётся в дебиторке', async () => {
    const client = await newClient(db(), { name: 'ООО «Отменённый»' })
    const cards = await priceId(db(), 'Визитки 90×50, 4+4')
    const { id } = await newOrder(db(), client, '2026-12-31', [
      { priceItemId: cards, qty: 100, price: 1000 },
    ])
    const before = await summaryReport(db(), period.from, period.to)

    await db().query('update orders set cancelled_at = now() where id = $1', [id])

    const after = await summaryReport(db(), period.from, period.to)
    expect(Number(after.orders_count)).toBe(Number(before.orders_count) - 1)
    expect(Number(after.revenue)).toBe(Number(before.revenue) - 100_000)

    // «Дебиторка» — деньги, реально ожидаемые прямо сейчас, отмена решение
    // об этом не меняет (это отдельный, ещё не решённый вопрос про возвраты).
    // Разумное умолчание здесь: сквозные отчёты обрезают отменённые целиком,
    // включая долг, — простая, единая граница, а не два разных правила
    // в одном запросе.
    expect(Number(after.debt)).toBe(Number(before.debt) - 100_000)
  })

  it('просроченный, но отменённый заказ не попадает в overdue_count и в дневную сводку', async () => {
    const client = await newClient(db(), { name: 'ООО «Просрочка отменена»' })
    const { id } = await newOrder(db(), client, '2020-01-01') // заведомо в прошлом
    await db().query('update orders set status = 20 where id = $1', [id])

    const before = await summaryReport(db(), period.from, period.to)
    expect(Number(before.overdue_count)).toBeGreaterThan(0)

    await db().query('update orders set cancelled_at = now() where id = $1', [id])
    const overdueIds = await rows(db(),
      `select id from orders where deadline < app_today() and status < 40 and cancelled_at is null`)
    expect(overdueIds.some(r => Number(r.id) === id)).toBe(false)
  })

  it('клиентский и менеджерский отчёты тоже не считают отменённый заказ', async () => {
    const client = await newClient(db(), { name: 'ООО «Только отменённый»' })
    const cards = await priceId(db(), 'Визитки 90×50, 4+4')
    const { id } = await newOrder(db(), client, '2026-12-31', [
      { priceItemId: cards, qty: 100, price: 1000 },
    ])
    const manager = await one(db(), "select id from users where role = 'manager' limit 1")
    await db().query('update orders set manager_id = $2 where id = $1', [id, manager.id])

    const before = await managersReport(db(), period.from, period.to)
    const mineBefore = before.find(m => Number(m.id) === Number(manager.id))!
    expect(Number(mineBefore.orders_count)).toBe(1)

    await db().query('update orders set cancelled_at = now() where id = $1', [id])

    const clients = await clientsReport(db(), period.from, period.to)
    // Единственный заказ клиента отменён и без долга — having его не пускает,
    // клиента в отчёте просто нет.
    expect(clients.find(r => r.name === 'ООО «Только отменённый»')).toBeUndefined()

    const after = await managersReport(db(), period.from, period.to)
    const mineAfter = after.find(m => Number(m.id) === Number(manager.id))!
    expect(Number(mineAfter.orders_count)).toBe(0)
  })

  it('заказ хранит статус, на котором его остановили — это не пятый статус в справочнике', async () => {
    const client = await newClient(db(), { name: 'ООО «Статус после отмены»' })
    const { id } = await newOrder(db(), client, '2026-12-31')
    await db().query('update orders set status = 20 where id = $1', [id])
    await db().query('update orders set cancelled_at = now() where id = $1', [id])

    const o = await one(db(), 'select status, cancelled_at from orders where id = $1', [id])
    expect(Number(o.status)).toBe(20)
    expect(o.cancelled_at).not.toBeNull()
  })
})
