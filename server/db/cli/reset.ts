import { rmSync } from 'node:fs'
import { DATA_DIR, useDb, closeDb } from '../client'
import { migrate } from '../migrate'
import { migrationsFromDisk } from '../migrations-fs'
import { seed } from '../seed'
import { run } from './run'

await run(async () => {
  // Сначала берём блокировку на пустом каталоге: если сервер жив, дальше не пойдём
  // и база останется целой.
  await useDb()
  await closeDb()

  rmSync(DATA_DIR, { recursive: true, force: true })
  console.log('База удалена')

  const db = await useDb()
  const fresh = await migrate(db, migrationsFromDisk())
  await seed(db)
  console.log(`База создана заново. Миграций: ${fresh.length}`)
  await closeDb()
})
