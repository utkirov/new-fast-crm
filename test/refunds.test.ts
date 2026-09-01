import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { freshDb, one, newClient, newOrder, priceId } from './helpers'

/**
 * Возврат денег клиенту (миграция 0012) — разумное умолчание по открытому
 * вопросу CLAUDE.md, не решение заказчика. Своя таблица, как у списания
 * бонуса: payments.amount строго положительна намеренно, заводить туда
 * отрицательные суммы — не тот размен.
 *
 * profit/margin сознательно не проверяются «уменьшились» — по дизайну они
 * возвратом не трогаются (см. комментарий в 0012_refunds.sql), это и
 * проверяет один из тестов ниже явно, а не тишиной.
 */
describe('Возврат денег клиенту', () => {
  let ctx: Awaited<ReturnType<typeof freshDb>>
  const db = () => ctx.db
  beforeAll(async () => { ctx = await freshDb() })
  afterAll(async () => { await ctx.close() })

  it('уменьшает paid и накопление, увеличивает due — но не трогает profit/margin', async () => {
    const client = await newClient(db(), { name: 'ООО «Возврат»' })
    const cards = await priceId(db(), 'Визитки 90×50, 4+4')
    const { id } = await newOrder(db(), client, '2026-12-31', [
      { priceItemId: cards, qty: 200, price: 1000 },
    ])
    await db().query(
      "insert into payments (order_id, amount, kind, method) values ($1,150000,'prepay','cash')", [id])

    const before = await one(db(),
      'select paid, due, profit, margin from order_finance where id = $1', [id])
    expect(Number(before.paid)).toBe(150_000)

    await db().query(
      "insert into refunds (order_id, amount, note) values ($1,50000,'клиент передумал')", [id])

    const after = await one(db(),
      'select paid, refunded, due, profit, margin from order_finance where id = $1', [id])
    expect(Number(after.paid)).toBe(100_000) // 150 000 − 50 000
    expect(Number(after.refunded)).toBe(50_000)
    expect(Number(after.due)).toBe(200_000 - 100_000)
    // Разумное умолчание: возврат не уменьшает прибыль — это отдельный,
    // ещё не решённый вопрос (см. открытые вопросы в CLAUDE.md).
    expect(Number(after.profit)).toBe(Number(before.profit))
    expect(Number(after.margin)).toBe(Number(before.margin))

    const acc = await one(db(), 'select accumulated from client_stats where id = $1', [client])
    expect(Number(acc.accumulated)).toBe(100_000) // 150 000 − 50 000
  })

  it('удаление возврата (DELETE /api/refunds/:id) восстанавливает paid и накопление', async () => {
    const client = await newClient(db(), { name: 'ООО «Передумали возврат»' })
    const { id } = await newOrder(db(), client, '2026-12-31')
    await db().query(
      "insert into payments (order_id, amount, kind, method) values ($1,80000,'prepay','cash')", [id])
    const { rows } = await db().query<{ id: string }>(
      'insert into refunds (order_id, amount) values ($1,30000) returning id', [id])
    const refundId = Number(rows[0]!.id)

    expect(Number((await one(db(), 'select paid from order_finance where id = $1', [id])).paid)).toBe(50_000)

    await db().query('delete from refunds where id = $1', [refundId])

    expect(Number((await one(db(), 'select paid, refunded from order_finance where id = $1', [id])).paid)).toBe(80_000)
    const acc = await one(db(), 'select accumulated from client_stats where id = $1', [client])
    expect(Number(acc.accumulated)).toBe(80_000)
  })

  it('бонус, заработанный с возвращённой оплаты, не списывается сам собой (разумное умолчание)', async () => {
    // Явная фиксация выбора: клиентский бонусный счёт из 0012 не трогается.
    // Если заказчик решит иначе — здесь первое место для правки.
    const client = await newClient(db(), { name: 'ООО «Бонус после возврата»' })
    const { id } = await newOrder(db(), client, '2026-12-31')
    await db().query(
      "insert into payments (order_id, amount, kind, method) values ($1,100000,'prepay','cash')", [id])
    expect(Number((await one(db(), 'select earned from client_bonus where id = $1', [client])).earned)).toBe(1000)

    await db().query('insert into refunds (order_id, amount) values ($1,100000)', [id])
    expect(Number((await one(db(), 'select earned from client_bonus where id = $1', [client])).earned)).toBe(1000)
  })

  it('нулевой и отрицательный возврат отклоняет база', async () => {
    const client = await newClient(db(), { name: 'ООО «Ноль возврата»' })
    const { id } = await newOrder(db(), client, '2026-12-31')
    await expect(
      db().query('insert into refunds (order_id, amount) values ($1,0)', [id]),
    ).rejects.toThrow()
    await expect(
      db().query('insert into refunds (order_id, amount) values ($1,-10)', [id]),
    ).rejects.toThrow()
  })
})
