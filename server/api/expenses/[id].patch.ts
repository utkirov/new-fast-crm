import { requireRole } from '../../utils/auth'
import { useDb } from '../../db/client'
import { int, text, textOrNull, isoDate, id as parseId } from '../../utils/validate'
import { audit } from '../../utils/audit'
import { money } from '../../../shared/format'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'director', 'finance')
  const expenseId = parseId(getRouterParam(event, 'id'), 'Расход')
  const body = await readBody(event)
  const db = await useDb()

  const amount = int(body?.amount, 'Сумма', { min: 1 })
  const { rows } = await db.query<{ id: string, order_id: string }>(
    `update expenses set date = $2, category = $3, amount = $4, note = $5
      where id = $1 returning id, order_id`,
    [
      expenseId,
      isoDate(body?.date, 'Дата'),
      text(body?.category, 'Категория', { max: 32 }),
      amount,
      textOrNull(body?.note, 'Комментарий', { max: 500 }),
    ],
  )
  if (!rows[0]) throw createError({ statusCode: 404, message: 'Расход не найден' })

  await audit(db, user, 'update', 'expense', expenseId, `Расход изменён на ${money(amount)}`,
    Number(rows[0].order_id))
  return { ok: true }
})
