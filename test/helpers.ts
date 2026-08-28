import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Db } from '../server/db/types'
import { createPgliteDb } from '../server/db/driver-pglite'
import { migrate } from '../server/db/migrate'
import { migrationsFromDisk } from '../server/db/migrations-fs'
import { seed } from '../server/db/seed'
import { replaceItems, type ItemInput } from '../server/utils/order-items'

/**
 * Чистая база в временном каталоге: миграции + справочники.
 *
 * standalone: false — база не занимает каталог блокировкой и не вешает
 * обработчик сигнала: тестовых баз в процессе десятки, и каждая добавляла
 * бы своего слушателя.
 */
export async function freshDb() {
  const dir = mkdtempSync(join(tmpdir(), 'insaff-test-'))
  const db = await createPgliteDb(dir, { standalone: false })
  await migrate(db, migrationsFromDisk())
  await seed(db)
  return {
    db,
    async close() {
      await db.close()
      rmSync(dir, { recursive: true, force: true })
    },
  }
}

export const rows = async (db: Db, sql: string, params: unknown[] = []) =>
  (await db.query(sql, params)).rows as any[]

export const one = async (db: Db, sql: string, params: unknown[] = []) =>
  (await rows(db, sql, params))[0]

/** Клиент со значениями по умолчанию — большинству тестов нужно только имя. */
export async function newClient(db: Db, over: Record<string, unknown> = {}) {
  const c = { name: 'ООО «Пример»', type: 'legal', lang: 'ru', start_amount: 0, manual_discount: null, phone: null, ...over }
  const { rows } = await db.query<{ id: string }>(
    `insert into clients (name, type, lang, start_amount, manual_discount, phone)
     values ($1,$2,$3,$4,$5,$6) returning id`,
    [c.name, c.type, c.lang, c.start_amount, c.manual_discount, c.phone],
  )
  return Number(rows[0]!.id)
}

/** Заказ вместе с составом — через тот же код, что и роут создания. */
export async function newOrder(
  db: Db,
  clientId: number,
  deadline: string,
  items: ItemInput[] = [],
) {
  const { rows } = await db.query<{ id: string, number: string }>(
    'insert into orders (client_id, deadline) values ($1,$2) returning id, number',
    [clientId, deadline],
  )
  const id = Number(rows[0]!.id)
  await replaceItems(db, id, items)
  return { id, number: rows[0]!.number }
}

/** id позиции прайса по названию — сиды кладут десяток известных строк. */
export const priceId = async (db: Db, name: string) =>
  Number((await one(db, 'select id from price_items where name = $1', [name])).id)
