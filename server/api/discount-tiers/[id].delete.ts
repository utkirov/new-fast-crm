import { requireRole } from '../../utils/auth'
import { useDb } from '../../db/client'
import { id as parseId } from '../../utils/validate'
import { audit } from '../../utils/audit'
import { money } from '../../../shared/format'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'director')
  const tierId = parseId(getRouterParam(event, 'id'), 'Уровень')
  const db = await useDb()

  const { rows } = await db.query<{ min_amount: string, percent: number }>(
    'delete from discount_tiers where id = $1 returning min_amount, percent',
    [tierId],
  )
  const gone = rows[0]
  if (!gone) throw createError({ statusCode: 404, message: 'Уровень не найден' })

  await audit(db, user, 'delete', 'discount_tier', tierId,
    `Убран уровень ${gone.percent}% от ${money(gone.min_amount)}`)
  return { ok: true }
})
