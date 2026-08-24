import type { PGlite } from '@electric-sql/pglite'

export interface Migration {
  name: string
  sql: string
}

/**
 * Миграции только вперёд. Уже применённый файл не правим — заводим новый.
 * Источник файлов передаётся снаружи: на сервере это server assets Nitro,
 * в CLI и тестах — файловая система.
 */
export async function migrate(db: PGlite, files: Migration[]): Promise<string[]> {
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
    await db.exec('begin;')
    try {
      await db.exec(sql)
      await db.query('insert into _migrations (name) values ($1)', [name])
      await db.exec('commit;')
      fresh.push(name)
    } catch (e) {
      await db.exec('rollback;')
      throw new Error(`Миграция ${name} не применилась: ${(e as Error).message}`)
    }
  }
  return fresh
}
