import { useDb, closeDb } from '../client'
import { migrate } from '../migrate'
import { migrationsFromDisk } from '../migrations-fs'
import { run } from './run'

await run(async () => {
  const db = await useDb()
  const fresh = await migrate(db, migrationsFromDisk())
  console.log(fresh.length ? `Применено миграций: ${fresh.join(', ')}` : 'Новых миграций нет')
  await closeDb()
})
