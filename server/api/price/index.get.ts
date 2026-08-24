import { requireUser } from '../../utils/auth'
import { useDb } from '../../db/client'

/** Прайс видят все роли. По умолчанию только действующие позиции. */
export default defineEventHandler(async (event) => {
  await requireUser(event)
  const db = await useDb()
  const all = String(getQuery(event).all ?? '') === '1'
  const { rows } = await db.query(
    `select id, name, unit, price, active from price_items
      where ($1 or active) order by active desc, name`,
    [all],
  )
  return rows
})
