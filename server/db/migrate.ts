import type { Db } from './types'

export interface Migration {
  name: string
  sql: string
}

/**
 * Миграции только вперёд. Уже применённый файл не правим — заводим новый.
 * Источник файлов передаётся снаружи: в CLI и тестах это файловая система,
 * на встроенной базе — server assets Nitro.
 *
 * Каждый файл применяется в своей транзакции, и это не украшение: на
 * настоящем Postgres соединений много, а голые begin/commit ушли бы в
 * разные соединения пула — половина миграции осталась бы без отката.
 */
export async function migrate(db: Db, files: Migration[]): Promise<string[]> {
  await db.exec(`
    create table if not exists _migrations (
      name text primary key,
      applied_at timestamptz not null default now()
    );
  `)

  const applied = new Set(
    (await db.query<{ name: string }>('select name from _migrations')).rows.map(r => r.name),
  )

  const fresh: string[] = []
  for (const { name, sql } of [...files].sort((a, b) => a.name.localeCompare(b.name))) {
    if (applied.has(name)) continue
    try {
      await db.transaction(async (tx) => {
        await tx.exec(sql)
        await tx.query('insert into _migrations (name) values ($1)', [name])
      })
      fresh.push(name)
    } catch (e) {
      throw new Error(`Миграция ${name} не применилась: ${(e as Error).message}`)
    }
  }
  return fresh
}
