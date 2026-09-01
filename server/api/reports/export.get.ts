import { requireRole } from '../../utils/auth'
import { useDb } from '../../db/client'
import { pick } from '../../utils/validate'
import { resolvePeriod } from '../../reports/queries'
import { buildWorkbook, type ReportKind } from '../../reports/workbook'

const FILE_NAMES: Record<ReportKind, string> = {
  summary: 'svodka',
  clients: 'clients',
  deviations: 'deviations',
  managers: 'managers',
  referrals: 'referrals',
}

export default defineEventHandler(async (event) => {
  await requireRole(event, 'director', 'finance')
  const query = getQuery(event)
  const report = pick(query.report ?? 'summary', 'Отчёт',
    ['summary', 'clients', 'deviations', 'managers', 'referrals'] as const)

  const db = await useDb()
  const { from, to } = await resolvePeriod(db, query)

  // Имя файла латиницей: кириллица в content-disposition требует RFC 5987,
  // а выгода нулевая — внутри книги все заголовки русские.
  setHeader(event, 'content-type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  setHeader(event, 'content-disposition',
    `attachment; filename="insaff-${FILE_NAMES[report]}-${from}_${to}.xlsx"`)
  return await buildWorkbook(db, report, from, to)
})
