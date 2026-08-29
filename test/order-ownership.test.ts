import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { freshDb, newClient, newOrder } from './helpers'
import { requireOwnOrder } from '../server/utils/auth'
import type { SessionUser } from '../shared/types'

/**
 * Менеджер видит и трогает только свои заказы. requireOwnOrder — общая
 * проверка на каждом заказ-роуте; здесь она проверяется напрямую, без
 * HTTP-обвязки. Права остальных ролей и границу «HTTP снаружи» держит
 * scripts/smoke.sh.
 */
describe('requireOwnOrder: менеджер видит только свой заказ', () => {
  let ctx: Awaited<ReturnType<typeof freshDb>>
  const db = () => ctx.db
  beforeAll(async () => { ctx = await freshDb() })
  afterAll(async () => { await ctx.close() })

  const asManager = (id: number): SessionUser => ({ id, login: 'm', name: 'М', role: 'manager' })
  const asDirector: SessionUser = { id: 999, login: 'd', name: 'Д', role: 'director' }

  it('свой заказ — проходит без ошибки', async () => {
    const client = await newClient(db(), { name: 'ООО «Своё»' })
    const order = await newOrder(db(), client, '2026-06-01')
    await db().query('update orders set manager_id = 1 where id = $1', [order.id])
    await expect(requireOwnOrder(db(), asManager(1), order.id)).resolves.toBeUndefined()
  })

  it('чужой заказ — 404, а не 403: для менеджера выглядит несуществующим', async () => {
    const client = await newClient(db(), { name: 'ООО «Чужое»' })
    const order = await newOrder(db(), client, '2026-06-02')
    await db().query('update orders set manager_id = 2 where id = $1', [order.id])
    await expect(requireOwnOrder(db(), asManager(1), order.id))
      .rejects.toMatchObject({ statusCode: 404 })
  })

  it('заказ без менеджера — тоже чужой для любого менеджера', async () => {
    const client = await newClient(db(), { name: 'ООО «Ничей»' })
    const order = await newOrder(db(), client, '2026-06-03')
    await expect(requireOwnOrder(db(), asManager(1), order.id)).rejects.toMatchObject({ statusCode: 404 })
  })

  it('директору ограничение не ставится вовсе', async () => {
    const client = await newClient(db(), { name: 'ООО «Для директора»' })
    const order = await newOrder(db(), client, '2026-06-04')
    await db().query('update orders set manager_id = 2 where id = $1', [order.id])
    await expect(requireOwnOrder(db(), asDirector, order.id)).resolves.toBeUndefined()
  })

  it('несуществующий заказ — тоже 404', async () => {
    await expect(requireOwnOrder(db(), asManager(1), 999999)).rejects.toMatchObject({ statusCode: 404 })
  })
})
