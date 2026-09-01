import { requireRole } from '../../utils/auth'
import { useDb } from '../../db/client'
import { referralsReport } from '../../reports/queries'

export default defineEventHandler(async (event) => {
  await requireRole(event, 'director', 'finance')
  return { rows: await referralsReport(await useDb()) }
})
