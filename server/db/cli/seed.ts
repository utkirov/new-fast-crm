import { useDb, closeDb } from '../client'
import { migrate } from '../migrate'
import { migrationsFromDisk } from '../migrations-fs'
import { seed } from '../seed'
import { run } from './run'

await run(async () => {
  const db = await useDb()
  await migrate(db, migrationsFromDisk())
  await seed(db)
  console.log('Справочники и демо-данные загружены')
  await closeDb()
})
