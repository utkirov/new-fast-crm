import { requireRole } from '../../utils/auth'
import { useDb } from '../../db/client'
import { int } from '../../utils/validate'
import { audit } from '../../utils/audit'
import { money } from '../../../shared/format'

/**
 * Уровни — данные, а не код: механизм накопительной скидки работает с фазы 1,
 * здесь у него появился интерфейс. Порог уникален, поэтому дубль ловим заранее
 * и отвечаем понятным текстом вместо ошибки уникального индекса.
 */
export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'director')
  const body = await readBody(event)
  const minAmount = int(body?.min_amount, 'Порог накопления')
  const percent = int(body?.percent, 'Процент скидки', { max: 100 })

  const db = await useDb()
  const clash = (await db.query('select 1 from discount_tiers where min_amount = $1', [minAmount])).rows[0]
  if (clash) {
    throw createError({ statusCode: 400, message: `Уровень с порогом ${money(minAmount)} уже есть` })
  }

  const { rows } = await db.query<{ id: string }>(
    'insert into discount_tiers (min_amount, percent) values ($1,$2) returning id',
    [minAmount, percent],
  )
  const id = Number(rows[0]!.id)
  await audit(db, user, 'create', 'discount_tier', id, `Уровень ${percent}% от ${money(minAmount)}`)
  return { id }
})
