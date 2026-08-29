import { requireRole } from '../../utils/auth'
import { useDb } from '../../db/client'
import { resolvePeriod, managersReport } from '../../reports/queries'

/** Кто из менеджеров сколько заказов создал — та же граница, что у «Сводки». */
export default defineEventHandler(async (event) => {
  await requireRole(event, 'director', 'finance')
  const db = await useDb()
  const { from, to } = await resolvePeriod(db, getQuery(event))
  return { from, to, rows: await managersReport(db, from, to) }
})
