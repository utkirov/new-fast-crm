import { useDb } from '../db/client'
import { migrate, type Migration } from '../db/migrate'
import { seed } from '../db/seed'

/**
 * Миграции применяются при старте сервера — забыть их нельзя.
 * Файлы берём из server assets: они попадают в сборку и одинаково
 * доступны в dev и в .output.
 */
export default defineNitroPlugin(async () => {
  const storage = useStorage('assets:migrations')
  const files: Migration[] = []
  for (const key of await storage.getKeys()) {
    if (!key.endsWith('.sql')) continue
    const sql = await storage.getItem<string>(key)
    if (sql) files.push({ name: key, sql: String(sql) })
  }

  const db = await useDb()
  const fresh = await migrate(db, files)
  if (fresh.length) console.log(`[db] применено миграций: ${fresh.join(', ')}`)

  // В разработке пустую базу заполняем сами: отдельным процессом это сделать
  // нельзя, пока сервер держит каталог (см. блокировку в client.ts).
  if (import.meta.dev) {
    const { rows } = await db.query<{ n: number }>('select count(*)::int n from users')
    if (rows[0]?.n === 0) {
      await seed(db)
      console.log('[db] база была пуста — загружены справочники и демо-учётки')
    }
  }
})
