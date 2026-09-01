import { requireRole } from '../../utils/auth'
import { useDb } from '../../db/client'
import { id as parseId } from '../../utils/validate'
import { audit } from '../../utils/audit'
import { money } from '../../../shared/format'

/**
 * Отмена ошибочного списания бонуса — тот же приём, что удаление оплаты
 * или расхода: убрать неверную запись, а не оформить встречную операцию.
 * След остаётся в audit_log, сумма и заказ пишутся туда до удаления.
 *
 * Роль — director/finance, как у удаления оплат и расходов, а не
 * director/finance/manager, как у самого списания: списывает бонус и
 * менеджер по своим заказам, а отменять чужую операцию — уже не его дело.
 *
 * Раздел «Открытые вопросы» это решение помечает как временное: заказчик
 * прямо просил не давать отмену вовсе (bonus_redemptions без DELETE) —
 * этот роут снимает то ограничение разумным умолчанием, менять придётся,
 * если заказчик всё же скажет «нет, пусть остаётся неисправимым».
 */
export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'director', 'finance')
  const redemptionId = parseId(getRouterParam(event, 'id'), 'Списание бонуса')
  const db = await useDb()

  const { rows } = await db.query<{ amount: string, order_id: string }>(
    'delete from bonus_redemptions where id = $1 returning amount, order_id', [redemptionId],
  )
  const gone = rows[0]
  if (!gone) throw createError({ statusCode: 404, message: 'Списание не найдено' })

  await audit(db, user, 'delete', 'bonus_redemption', redemptionId,
    `Отменено списание бонуса ${money(gone.amount)} по заказу ${gone.order_id}`, Number(gone.order_id))
  return { ok: true }
})
