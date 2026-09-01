import { requireRole } from '../../../utils/auth'
import { useDb } from '../../../db/client'
import { int, textOrNull, isoDateOrNull, id as parseId } from '../../../utils/validate'
import { audit } from '../../../utils/audit'
import { money } from '../../../../shared/format'

/**
 * Возврат денег клиенту — разумное умолчание по открытому вопросу CLAUDE.md,
 * ждёт подтверждения заказчиком. director/finance — та же граница, что
 * у оплат и расходов: возврат такой же денежный факт, как они.
 *
 * Больше уже уплаченного не возвращаем — иначе paid ушёл бы в минус,
 * а это уже не возврат, а произвольное число.
 */
export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'director', 'finance')
  const orderId = parseId(getRouterParam(event, 'id'), 'Заказ')
  const body = await readBody(event)
  const db = await useDb()

  const amount = int(body?.amount, 'Сумма', { min: 1 })
  const date = isoDateOrNull(body?.date, 'Дата возврата')

  const fin = (await db.query<{ paid: string }>(
    'select paid from order_finance where id = $1', [orderId],
  )).rows[0]
  if (!fin) throw createError({ statusCode: 404, message: 'Заказ не найден' })
  if (amount > Number(fin.paid)) {
    throw createError({ statusCode: 400, message: `По заказу внесено только ${money(fin.paid)} — больше не вернуть` })
  }

  const { rows } = await db.query<{ id: string }>(
    `insert into refunds (order_id, date, amount, note, created_by)
     values ($1, coalesce($2::date, app_today()), $3, $4, $5) returning id`,
    [orderId, date, amount, textOrNull(body?.note, 'Комментарий', { max: 500 }), user.id],
  )
  const id = Number(rows[0]!.id)
  await audit(db, user, 'create', 'refund', id, `Возврат ${money(amount)} по заказу ${orderId}`, orderId)
  return { id }
})
