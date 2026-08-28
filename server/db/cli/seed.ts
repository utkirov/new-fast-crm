import { useDb, closeDb, isEmbedded } from '../client'
import { migrate } from '../migrate'
import { migrationsFromDisk } from '../migrations-fs'
import { seedReference, seedDemo } from '../seed'
import { run } from './run'

await run(async () => {
  const db = await useDb()
  await migrate(db, migrationsFromDisk())
  await seedReference(db)
  console.log('Справочники загружены: статусы, категории расходов, уровень скидки')

  /**
   * Демо-данные — только во встроенную базу. Три учётки с паролем, равным
   * логину, в базе, смотрящей в интернет, — это открытая дверь; ошибиться
   * тут стоит слишком дорого, поэтому не флаг с подтверждением, а отказ.
   *
   * Первого настоящего директора заводит db:admin.
   */
  if (isEmbedded()) {
    await seedDemo(db)
    console.log('Демо-данные загружены: учётки трёх ролей, показательный прайс, клиенты')
  } else {
    console.log('Внешняя база: демо-данные пропущены. Директора заведите командой db:admin')
  }
  await closeDb()
})
