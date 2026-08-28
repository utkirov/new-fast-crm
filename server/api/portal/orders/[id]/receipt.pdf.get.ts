import { requireClient } from '../../../../utils/portal'
import { useDb } from '../../../../db/client'
import { id as parseId } from '../../../../utils/validate'
import { buildReceipt } from '../../../../pdf/receipt'
import { receiptData } from '../../../../pdf/receipt-data'
import { receiptFonts } from '../../../../pdf/fonts-assets'

/**
 * Чек в кабинете клиента. Роут отдельный, а не общий со служебным:
 * так служебный остаётся строго за сессией сотрудника, и ослабить его
 * ради кабинета не пришлось.
 *
 * Принадлежность заказа проверяется до генерации — чужой номер в адресе
 * даёт 404. Расхода и прибыли в документе нет по построению: receiptData
 * их не запрашивает.
 */
export default defineEventHandler(async (event) => {
  const me = await requireClient(event)
  const orderId = parseId(getRouterParam(event, 'id'), 'Заказ')
  const db = await useDb()

  const own = await db.query(
    'select 1 from orders where id = $1 and client_id = $2', [orderId, me.id],
  )
  if (!own.rows.length) throw createError({ statusCode: 404, message: 'Заказ не найден' })

  const data = await receiptData(db, orderId)
  if (!data) throw createError({ statusCode: 404, message: 'Заказ не найден' })

  const pdf = await buildReceipt(data, await receiptFonts())
  setHeader(event, 'content-type', 'application/pdf')
  setHeader(event, 'content-disposition',
    `${getQuery(event).view ? 'inline' : 'attachment'}; filename="${data.number}.pdf"`)
  return pdf
})
