import { useDb, closeDb, isEmbedded, DATA_DIR } from '../client'
import { migrate } from '../migrate'
import { migrationsFromDisk } from '../migrations-fs'
import { run } from './run'

await run(async () => {
  // На внешней базе это единственный способ применить миграции: приложение
  // при старте их больше не гоняет — экземпляров несколько, была бы гонка.
  const where = isEmbedded()
    ? `встроенная база ${DATA_DIR}`
    : 'внешний Postgres из DATABASE_URL'
  console.log(`Куда: ${where}`)

  const db = await useDb()
  const fresh = await migrate(db, migrationsFromDisk())
  console.log(fresh.length ? `Применено миграций: ${fresh.join(', ')}` : 'Новых миграций нет')
  await closeDb()
})
