import { requireUser } from '../../../utils/auth'
import { useDb } from '../../../db/client'
import { id as parseId } from '../../../utils/validate'
import { buildReceipt, FONT_FILES } from '../../../pdf/receipt'
import { receiptData } from '../../../pdf/receipt-data'

let cachedFonts: Record<string, Uint8Array> | null = null

async function fonts() {
  if (cachedFonts) return cachedFonts
  const storage = useStorage('assets:pdffonts')
  const out: Record<string, Uint8Array> = {}
  for (const name of FONT_FILES) {
    const raw = await storage.getItemRaw<Uint8Array>(name)
    if (!raw) throw createError({ statusCode: 500, message: `Шрифт чека не найден: ${name}` })
    out[name] = raw
  }
  return (cachedFonts = out)
}

/**
 * Чек собирается на сервере и отдаётся готовым файлом. Так расход физически
 * не может утечь в документ, а права проверяются до генерации.
 * Публичной ссылки нет: роут за сессией.
 */
export default defineEventHandler(async (event) => {
  await requireUser(event)
  const orderId = parseId(getRouterParam(event, 'id'), 'Заказ')
  const data = await receiptData(await useDb(), orderId)
  if (!data) throw createError({ statusCode: 404, message: 'Заказ не найден' })

  setHeader(event, 'content-type', 'application/pdf')
  setHeader(event, 'content-disposition', `attachment; filename="${data.number}.pdf"`)
  return await buildReceipt(data, await fonts())
})
