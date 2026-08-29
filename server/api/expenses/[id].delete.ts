import { requireRole } from '../../utils/auth'
import { useDb } from '../../db/client'
import { id as parseId } from '../../utils/validate'
import { audit } from '../../utils/audit'
import { money } from '../../../shared/format'

/** Парный к правке расхода: ошибочную строку надо чем-то убирать. */
export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'director', 'finance')
  const expenseId = parseId(getRouterParam(event, 'id'), 'Расход')
  const db = await useDb()

  const { rows } = await db.query<{ amount: string, order_id: string }>(
    'delete from expenses where id = $1 returning amount, order_id', [expenseId],
  )
  const gone = rows[0]
  if (!gone) throw createError({ statusCode: 404, message: 'Расход не найден' })

  await audit(db, user, 'delete', 'expense', expenseId,
    `Удалён расход ${money(gone.amount)} по заказу ${gone.order_id}`, Number(gone.order_id))
  return { ok: true }
})
