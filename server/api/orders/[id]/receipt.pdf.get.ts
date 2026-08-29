import { requireUser, requireOwnOrder } from '../../../utils/auth'
import { useDb } from '../../../db/client'
import { id as parseId } from '../../../utils/validate'
import { buildReceipt } from '../../../pdf/receipt'
import { receiptData } from '../../../pdf/receipt-data'
import { receiptFonts } from '../../../pdf/fonts-assets'

/**
 * Чек собирается на сервере и отдаётся готовым файлом. Так расход физически
 * не может утечь в документ, а права проверяются до генерации.
 * Публичной ссылки нет: роут за сессией.
 */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const orderId = parseId(getRouterParam(event, 'id'), 'Заказ')
  const db = await useDb()
  await requireOwnOrder(db, user, orderId)
  const data = await receiptData(db, orderId)
  if (!data) throw createError({ statusCode: 404, message: 'Заказ не найден' })

  // ?view=1 — открыть в смотрелке браузера, не скачивая. Менеджер отправляет
  // чек клиенту в мессенджер и до этого хочет увидеть, что именно отправляет:
  // раньше файл падал в «Загрузки» вслепую.
  const inline = String(getQuery(event).view ?? '') === '1'
  setHeader(event, 'content-type', 'application/pdf')
  setHeader(event, 'content-disposition',
    `${inline ? 'inline' : 'attachment'}; filename="${data.number}.pdf"`)
  return await buildReceipt(data, await receiptFonts())
})
