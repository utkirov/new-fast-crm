import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Migration } from './migrate'

/** Чтение миграций с диска — для CLI и тестов. */
export function migrationsFromDisk(
  dir = resolve(process.cwd(), 'server/db/migrations'),
): Migration[] {
  return readdirSync(dir)
    .filter(f => f.endsWith('.sql'))
    .sort()
    .map(name => ({ name, sql: readFileSync(resolve(dir, name), 'utf8') }))
}
