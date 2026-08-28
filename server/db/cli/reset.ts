import { rmSync } from 'node:fs'
import { DATA_DIR, useDb, closeDb, isEmbedded } from '../client'
import { migrate } from '../migrate'
import { migrationsFromDisk } from '../migrations-fs'
import { seed } from '../seed'
import { run } from './run'

await run(async () => {
  /**
   * Только для встроенной базы. Снаружи «сбросить» означало бы снести схему
   * в чужом Postgres — это могла бы оказаться боевая база с деньгами
   * клиентов, а команда выглядит невинно. Ошибиться тут стоит слишком дорого,
   * поэтому отказываемся, а не спрашиваем подтверждение.
   */
  if (!isEmbedded()) {
    throw new Error(
      'db:reset работает только со встроенной базой. Сейчас задан DATABASE_URL, '
      + 'то есть внешний Postgres — сносить его схему этой командой нельзя. '
      + 'Пересоздайте базу в панели Supabase и примените миграции: pnpm run db:migrate',
    )
  }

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
