import { requireRole } from '../../utils/auth'
import { useDb } from '../../db/client'
import { resolvePeriod, summaryReport } from '../../reports/queries'

/** Сводка закрыта от менеджера: в ней расходы и прибыль. */
export default defineEventHandler(async (event) => {
  await requireRole(event, 'director', 'finance')
  const db = await useDb()
  const { from, to } = await resolvePeriod(db, getQuery(event))
  return await summaryReport(db, from, to)
})
