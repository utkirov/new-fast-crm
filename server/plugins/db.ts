import { useDb, isEmbedded } from '../db/client'
import { migrate, type Migration } from '../db/migrate'
import { seed } from '../db/seed'

/**
 * Подготовка базы при старте — только для встроенной базы.
 *
 * На настоящем Postgres так делать нельзя: экземпляров приложения несколько,
 * и каждый холодный старт кинулся бы применять миграции одновременно с
 * остальными. Там это отдельная команда `pnpm run db:migrate`, которую
 * запускают один раз при выкатке.
 *
 * У встроенной базы процесс один по определению, гонки нет, а забыть
 * миграции на чистом чекауте слишком легко.
 */
export default defineNitroPlugin(async () => {
  const db = await useDb()

  if (!isEmbedded()) {
    console.log('[db] внешний Postgres: миграции применяются командой db:migrate')
    return
  }

  const storage = useStorage('assets:migrations')
  const files: Migration[] = []
  for (const key of await storage.getKeys()) {
    if (!key.endsWith('.sql')) continue
    const sql = await storage.getItem<string>(key)
    if (sql) files.push({ name: key, sql: String(sql) })
  }

  const fresh = await migrate(db, files)
  if (fresh.length) console.log(`[db] применено миграций: ${fresh.join(', ')}`)

  // В разработке пустую базу заполняем сами: отдельным процессом это сделать
  // нельзя, пока сервер держит каталог (см. блокировку в driver-pglite.ts).
  if (import.meta.dev) {
    const { rows } = await db.query<{ n: number }>('select count(*)::int n from users')
    if (rows[0]?.n === 0) {
      await seed(db)
      console.log('[db] база была пуста — загружены справочники и демо-учётки')
    }
  }
})
