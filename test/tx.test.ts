import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { freshDb, rows, newClient, priceId } from './helpers'
import { replaceItems } from '../server/utils/order-items'

/**
 * Регрессия на изоляцию транзакций.
 *
 * Соединение у PGlite одно на весь процесс. Пока роуты открывали транзакцию
 * через exec('begin'), два одновременных запроса складывались в одну: между
 * begin и commit стоит await, второй обработчик успевал влезть внутрь, и
 * откат первого уносил записи второго. Проверено — так и было.
 *
 * db.transaction() берёт эксклюзивную блокировку соединения на всё время
 * колбэка. Если кто-нибудь вернёт голые begin/commit, этот тест упадёт:
 * откат неудачного заказа снесёт и удачный.
 */
describe('Транзакции: одно соединение на процесс', () => {
  let ctx: Awaited<ReturnType<typeof freshDb>>
  const db = () => ctx.db
  beforeAll(async () => { ctx = await freshDb() })
  afterAll(async () => { await ctx.close() })

  it('одновременные заказы не складываются в одну транзакцию', async () => {
    const client = await newClient(db(), { name: 'ООО «Гонка»' })
    const cards = await priceId(db(), 'Визитки 90×50, 4+4')

    // Повторяет orders/index.post: заказ и его состав пишутся вместе.
    const create = (deadline: string, fail: boolean) =>
      db().transaction(async (tx) => {
        const { rows: r } = await tx.query<{ id: string }>(
          'insert into orders (client_id, deadline) values ($1,$2) returning id',
          [client, deadline],
        )
        const id = Number(r[0]!.id)
        await replaceItems(tx, id, [{ priceItemId: cards, qty: 100, price: null }])
        if (fail) throw new Error('позиция прайса не найдена')
        return id
      })

    const [bad, good] = await Promise.allSettled([
      create('2026-12-30', true),
      create('2026-12-31', false),
    ])

    expect(bad!.status).toBe('rejected')
    expect(good!.status).toBe('fulfilled')

    // Уцелеть должен ровно один заказ — тот, что не падал, вместе с составом.
    const left = await rows(db(), 'select id, deadline from orders where client_id = $1', [client])
    expect(left).toHaveLength(1)

    const items = await rows(db(), 'select id from order_items where order_id = $1', [left[0]!.id])
    expect(items).toHaveLength(1)
  })
})
