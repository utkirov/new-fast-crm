import { FONT_FILES } from './receipt'

let cached: Record<string, Uint8Array> | null = null

/**
 * Начертания чека из server assets Nitro. Кэш на процесс: файл читается один
 * раз, дальше отдаётся из памяти — чек скачивают часто.
 *
 * Общий для служебного роута и для кабинета клиента: два одинаковых загрузчика
 * разошлись бы при первой же правке.
 */
export async function receiptFonts(): Promise<Record<string, Uint8Array>> {
  if (cached) return cached
  const storage = useStorage('assets:pdffonts')
  const out: Record<string, Uint8Array> = {}
  for (const name of FONT_FILES) {
    const raw = await storage.getItemRaw<Uint8Array>(name)
    if (!raw) throw createError({ statusCode: 500, message: `Шрифт чека не найден: ${name}` })
    out[name] = raw
  }
  return (cached = out)
}
