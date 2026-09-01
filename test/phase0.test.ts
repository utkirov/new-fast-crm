import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createPgliteDb } from '../server/db/driver-pglite'
import { freshDb, rows, one } from './helpers'
import { migrate } from '../server/db/migrate'
import { migrationsFromDisk } from '../server/db/migrations-fs'
import { seed } from '../server/db/seed'

describe('Фаза 0, сценарий 1: база создаётся с нуля и переживает повторный прогон', () => {
  let ctx: Awaited<ReturnType<typeof freshDb>>
  beforeAll(async () => { ctx = await freshDb() })
  afterAll(async () => { await ctx.close() })

  it('миграции применились и записались в журнал', async () => {
    const applied = await rows(ctx.db, 'select name from _migrations order by name')
    expect(applied.map(r => r.name)).toEqual(
      ['0001_init.sql', '0002_order_item_price_ref.sql', '0003_audit_log.sql',
       '0004_clients_and_price_groups.sql', '0005_price_cost.sql',
       '0006_checklist_and_payment_note.sql', '0007_client_portal.sql',
       '0008_price_photo_colors.sql', '0009_price_categories_outsource_flag_audit_order.sql',
       '0010_bonus_wallet.sql', '0011_order_cancellation.sql', '0012_refunds.sql'])
  })

  it('справочники заполнены', async () => {
    expect(Number((await one(ctx.db, 'select count(*) c from order_statuses')).c)).toBe(4)
    expect(Number((await one(ctx.db, 'select count(*) c from expense_categories')).c)).toBe(6)
    expect(Number((await one(ctx.db, 'select count(*) c from users')).c)).toBe(3)
    expect(Number((await one(ctx.db, 'select count(*) c from price_items')).c)).toBe(10)
  })

  it('действующий уровень скидки один: 0% — 1% с оплаты копится бонусом', async () => {
    const tiers = await rows(ctx.db, 'select min_amount, percent from discount_tiers')
    expect(tiers).toHaveLength(1)
    expect(Number(tiers[0].min_amount)).toBe(0)
    expect(tiers[0].percent).toBe(0)
  })

  it('повторный прогон миграций и сидов ничего не дублирует и не ломает', async () => {
    const fresh = await migrate(ctx.db, migrationsFromDisk())
    expect(fresh).toEqual([])
    await seed(ctx.db)
    await seed(ctx.db)
    expect(Number((await one(ctx.db, 'select count(*) c from users')).c)).toBe(3)
    expect(Number((await one(ctx.db, 'select count(*) c from price_items')).c)).toBe(10)
    expect(Number((await one(ctx.db, 'select count(*) c from discount_tiers')).c)).toBe(1)
  })

  it('чистое закрытие базы не сжигает номера заказов', async () => {
    // Postgres пишет значения последовательности в WAL блоками по 32. Если база
    // закрылась нечисто, при следующем старте она поднимает последовательность
    // до записанной границы — и номер заказа прыгает: INS-2026-0034 →
    // INS-2026-0067. Поэтому драйвер встроенной базы обязан звать close()
    // при остановке процесса; тест закрепляет, что чистого закрытия хватает.
    //
    // На настоящем Postgres этой беды нет вовсе — тест про встроенный движок.
    const dir = mkdtempSync(join(tmpdir(), 'insaff-seq-'))
    const numbers: number[] = []
    for (let i = 0; i < 3; i++) {
      const db = await createPgliteDb(dir, { standalone: false })
      if (i === 0) await migrate(db, migrationsFromDisk())
      numbers.push(Number((await db.query<{ n: string }>(
        "select nextval('order_number_seq') n")).rows[0]!.n))
      await db.close()
    }
    rmSync(dir, { recursive: true, force: true })
    expect(numbers).toEqual([numbers[0], numbers[0]! + 1, numbers[0]! + 2])
  })

  it('app_today() отдаёт ташкентскую дату, а не UTC', async () => {
    const dbDate = String((await one(ctx.db, "select app_today()::text d")).d)
    const tashkent = new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10)
    expect(dbDate).toBe(tashkent)
  })
})
