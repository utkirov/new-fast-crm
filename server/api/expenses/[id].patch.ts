import { requireRole } from '../../utils/auth'
import { useDb } from '../../db/client'
import { int, text, textOrNull, isoDate, id as parseId } from '../../utils/validate'

export default defineEventHandler(async (event) => {
  await requireRole(event, 'director', 'finance')
  const expenseId = parseId(getRouterParam(event, 'id'), 'Расход')
  const body = await readBody(event)
  const db = await useDb()

  const { rows } = await db.query(
    `update expenses set date = $2, category = $3, amount = $4, note = $5
      where id = $1 returning id`,
    [
      expenseId,
      isoDate(body?.date, 'Дата'),
      text(body?.category, 'Категория', { max: 32 }),
      int(body?.amount, 'Сумма', { min: 1 }),
      textOrNull(body?.note, 'Комментарий', { max: 500 }),
    ],
  )
  if (!rows[0]) throw createError({ statusCode: 404, message: 'Расход не найден' })
  return { ok: true }
})
