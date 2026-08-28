import { useDb, closeDb } from '../client'
import { migrate } from '../migrate'
import { migrationsFromDisk } from '../migrations-fs'
import { parseCatalog, importCatalog, MARKUP } from '../import-price'
import { run } from './run'

await run(async () => {
  const file = process.argv[2]
  if (!file) throw new Error('Укажите файл: pnpm run db:import-price "путь/к/прайсу.xlsx"')

  const markupArg = process.argv.find(a => a.startsWith('--markup='))
  const markup = markupArg ? Number(markupArg.split('=')[1]) : MARKUP
  if (!Number.isFinite(markup) || markup <= 0) throw new Error('Наценка должна быть числом больше нуля')

  const groups = await parseCatalog(file)
  if (!groups.length) throw new Error('В файле не нашлось ни одной позиции — проверьте, тот ли это прайс')

  const db = await useDb()
  await migrate(db, migrationsFromDisk())
  const r = await importCatalog(db, groups, markup)

  console.log(`\nЗагружено: групп ${r.groups}, позиций ${r.items}, тиражей ${r.tiers}. Наценка ×${markup}`)
  if (r.unpriced.length) {
    console.log(`\nБез цены — заведены, но выключены (${r.unpriced.length}):`)
    for (const n of r.unpriced) console.log(`  · ${n}`)
  }
  if (r.warnings.length) {
    console.log(`\nСтранности файла (${r.warnings.length}) — ничего не чинил:`)
    for (const w of r.warnings) console.log(`  · ${w}`)
  }
  console.log()
  await closeDb()
})
