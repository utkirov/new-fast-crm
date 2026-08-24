import { requireRole } from '../../utils/auth'
import { useDb } from '../../db/client'
import { resolvePeriod, deviationsReport } from '../../reports/queries'

export default defineEventHandler(async (event) => {
  await requireRole(event, 'director', 'finance')
  const db = await useDb()
  const { from, to } = await resolvePeriod(db, getQuery(event))
  return { from, to, rows: await deviationsReport(db, from, to) }
})
