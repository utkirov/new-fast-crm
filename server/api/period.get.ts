import { requireUser } from '../utils/auth'
import { useDb } from '../db/client'
import { resolvePeriod } from '../reports/queries'

/**
 * Период по умолчанию для отчётов. Отдаёт сервер, а не браузер: «сегодня»
 * в проекте — только app_today(), часы клиентской машины к делу не относятся.
 */
export default defineEventHandler(async (event) => {
  await requireUser(event)
  return await resolvePeriod(await useDb(), {})
})
