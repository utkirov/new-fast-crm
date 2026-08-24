import { requireRole } from '../../utils/auth'
import { useDb } from '../../db/client'
import { int, id as parseId } from '../../utils/validate'
import { audit } from '../../utils/audit'
import { money } from '../../../shared/format'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'director')
  const tierId = parseId(getRouterParam(event, 'id'), 'Уровень')
  const body = await readBody(event)
  const minAmount = int(body?.min_amount, 'Порог накопления')
  const percent = int(body?.percent, 'Процент скидки', { max: 100 })

  const db = await useDb()
  const clash = (await db.query(
    'select 1 from discount_tiers where min_amount = $1 and id <> $2', [minAmount, tierId],
  )).rows[0]
  if (clash) {
    throw createError({ statusCode: 400, message: `Уровень с порогом ${money(minAmount)} уже есть` })
  }

  const { rows } = await db.query(
    'update discount_tiers set min_amount = $2, percent = $3 where id = $1 returning id',
    [tierId, minAmount, percent],
  )
  if (!rows[0]) throw createError({ statusCode: 404, message: 'Уровень не найден' })

  // Уже созданные заказы это не трогает: их скидка заморожена триггером.
  await audit(db, user, 'update', 'discount_tier', tierId, `Уровень ${percent}% от ${money(minAmount)}`)
  return { ok: true }
})
