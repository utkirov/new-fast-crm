import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { migrate } from '../server/db/migrate'
import { migrationsFromDisk } from '../server/db/migrations-fs'
import { seed } from '../server/db/seed'

/** Чистая база в временном каталоге: миграции + справочники. */
export async function freshDb() {
  const dir = mkdtempSync(join(tmpdir(), 'insaff-test-'))
  const db = new PGlite(dir)
  await db.waitReady
  await db.exec("set timezone = 'Asia/Tashkent';")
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

export const rows = async (db: PGlite, sql: string, params: unknown[] = []) =>
  (await db.query(sql, params)).rows as any[]

export const one = async (db: PGlite, sql: string, params: unknown[] = []) =>
  (await rows(db, sql, params))[0]
