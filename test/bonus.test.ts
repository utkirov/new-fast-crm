import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { freshDb, one, newClient, newOrder, priceId } from './helpers'

/**
 * Бонусный счёт (миграция 0010): 1% каждой оплаты копится и тратится позже,
 * а не уменьшает сумму заказа при создании. Проверяется отдельно от
 * discount_percent (тот покрыт в phase1/phase3), потому что вся арифметика
 * здесь — представления `client_bonus` и `order_finance.bonus_redeemed`,
 * и разъехавшееся с кодом представление тесты на скидку не поймают:
 * ровно так был найден исходный баг — сид продолжал давать 1% скидки
 * поверх уже работающего бонуса, и оба теста поодиночке выглядели зелёными.
 */
describe('Бонусный счёт', () => {
  let ctx: Awaited<ReturnType<typeof freshDb>>
  const db = () => ctx.db
  beforeAll(async () => { ctx = await freshDb() })
  afterAll(async () => { await ctx.close() })

  it('1% с оплаты копится на счёт, а не уменьшает сумму договора', async () => {
    const client = await newClient(db(), { name: 'ООО «Копилка»' })
    const cards = await priceId(db(), 'Визитки 90×50, 4+4')
    const { id } = await newOrder(db(), client, '2026-12-31', [
      { priceItemId: cards, qty: 1000, price: 1000 },
    ])
    const totalBefore = Number((await one(db(), 'select total from order_finance where id = $1', [id])).total)
    expect(totalBefore).toBe(1_000_000) // discount_percent = 0 — заказ не подешевел

    await db().query(
      "insert into payments (order_id, amount, kind, method) values ($1,300000,'prepay','cash')", [id])

    const bonus = await one(db(), 'select earned, spent, balance from client_bonus where id = $1', [client])
    expect(Number(bonus.earned)).toBe(3_000) // round(300000 * 0.01)
    expect(Number(bonus.spent)).toBe(0)
    expect(Number(bonus.balance)).toBe(3_000)

    const totalAfter = Number((await one(db(), 'select total from order_finance where id = $1', [id])).total)
    expect(totalAfter).toBe(totalBefore) // бонус живёт отдельно от суммы договора
  })

  it('начисление считается по каждой оплате отдельно, а не по их сумме', async () => {
    // round(amount * 0.01) на уровне строки — то же правило 19, что для
    // сумм позиций заказа: три оплаты по 149 округляются порознь (по 1),
    // а не как round(447 * 0.01) = 4. Разница на одной оплате не видна,
    // на потоке мелких — накапливается.
    const client = await newClient(db(), { name: 'ООО «Округление»' })
    const { id } = await newOrder(db(), client, '2026-12-31')
    for (let i = 0; i < 3; i++) {
      await db().query(
        "insert into payments (order_id, amount, kind, method) values ($1,149,'prepay','cash')", [id])
    }
    const bonus = await one(db(), 'select earned from client_bonus where id = $1', [client])
    expect(Number(bonus.earned)).toBe(3) // 3 × round(149 × 0.01) = 3 × 1
  })

  it('списание уменьшает due и profit заказа, но не трогает paid и накопление', async () => {
    const client = await newClient(db(), { name: 'ООО «Списание»' })
    const cards = await priceId(db(), 'Визитки 90×50, 4+4')
    const { id } = await newOrder(db(), client, '2026-12-31', [
      { priceItemId: cards, qty: 200, price: 1000 },
    ])
    await db().query(
      "insert into payments (order_id, amount, kind, method) values ($1,100000,'prepay','cash')", [id])
    // earned = round(100000 * 0.01) = 1000

    await db().query(
      'insert into bonus_redemptions (order_id, client_id, amount) values ($1,$2,700)', [id, client])

    const f = await one(db(),
      'select paid, bonus_redeemed, due, profit from order_finance where id = $1', [id])
    expect(Number(f.paid)).toBe(100_000)
    expect(Number(f.bonus_redeemed)).toBe(700)
    expect(Number(f.due)).toBe(200_000 - 100_000 - 700)
    expect(Number(f.profit)).toBe(200_000 - 700) // расходов нет, вычтен только бонус

    // Списание — не оплата: оно не должно кормить само себя следующим 1%.
    const bonus = await one(db(), 'select earned, spent, balance from client_bonus where id = $1', [client])
    expect(Number(bonus.earned)).toBe(1000)
    expect(Number(bonus.spent)).toBe(700)
    expect(Number(bonus.balance)).toBe(300)
    const acc = await one(db(), 'select accumulated a from client_stats where id = $1', [client])
    expect(Number(acc.a)).toBe(100_000) // не 100_700 — бонус в накопление не идёт
  })

  it('счёт общий на клиента: списание на одном заказе уменьшает баланс, видимый на другом', async () => {
    const client = await newClient(db(), { name: 'ООО «Два заказа»' })
    const cards = await priceId(db(), 'Визитки 90×50, 4+4')
    const first = await newOrder(db(), client, '2026-12-31', [{ priceItemId: cards, qty: 100, price: 1000 }])
    const second = await newOrder(db(), client, '2026-12-31', [{ priceItemId: cards, qty: 100, price: 1000 }])

    await db().query(
      "insert into payments (order_id, amount, kind, method) values ($1,200000,'prepay','cash')", [first.id])
    expect(Number((await one(db(), 'select balance from client_bonus where id = $1', [client])).balance)).toBe(2000)

    // Тратим бонус, заработанный на первом заказе, на втором.
    await db().query(
      'insert into bonus_redemptions (order_id, client_id, amount) values ($1,$2,1500)', [second.id, client])

    expect(Number((await one(db(), 'select balance from client_bonus where id = $1', [client])).balance)).toBe(500)
    expect(Number((await one(db(), 'select bonus_redeemed from order_finance where id = $1', [first.id])).bonus_redeemed)).toBe(0)
    expect(Number((await one(db(), 'select bonus_redeemed from order_finance where id = $1', [second.id])).bonus_redeemed)).toBe(1500)
  })

  it('отмена списания (DELETE /api/bonus-redemptions/:id) возвращает бонус на счёт', async () => {
    // Механика — та же, что у отмены оплаты/расхода: удаление строки
    // журнала, а не встречная запись. client_bonus и order_finance —
    // представления, они это подхватят сами, роуту нечего пересчитывать.
    const client = await newClient(db(), { name: 'ООО «Передумали»' })
    const cards = await priceId(db(), 'Визитки 90×50, 4+4')
    const { id } = await newOrder(db(), client, '2026-12-31', [
      { priceItemId: cards, qty: 200, price: 1000 },
    ])
    await db().query(
      "insert into payments (order_id, amount, kind, method) values ($1,100000,'prepay','cash')", [id])

    const { rows } = await db().query<{ id: string }>(
      'insert into bonus_redemptions (order_id, client_id, amount) values ($1,$2,700) returning id',
      [id, client])
    const redemptionId = Number(rows[0]!.id)
    expect(Number((await one(db(), 'select balance from client_bonus where id = $1', [client])).balance)).toBe(300)

    await db().query('delete from bonus_redemptions where id = $1', [redemptionId])

    const bonus = await one(db(), 'select spent, balance from client_bonus where id = $1', [client])
    expect(Number(bonus.spent)).toBe(0)
    expect(Number(bonus.balance)).toBe(1000)
    const f = await one(db(), 'select bonus_redeemed, due from order_finance where id = $1', [id])
    expect(Number(f.bonus_redeemed)).toBe(0)
    expect(Number(f.due)).toBe(200_000 - 100_000)
  })

  it('нулевое и отрицательное списание отклоняет база', async () => {
    const client = await newClient(db(), { name: 'ООО «Ноль»' })
    const { id } = await newOrder(db(), client, '2026-12-31')
    await expect(
      db().query('insert into bonus_redemptions (order_id, client_id, amount) values ($1,$2,0)', [id, client]),
    ).rejects.toThrow()
    await expect(
      db().query('insert into bonus_redemptions (order_id, client_id, amount) values ($1,$2,-100)', [id, client]),
    ).rejects.toThrow()
  })
})
