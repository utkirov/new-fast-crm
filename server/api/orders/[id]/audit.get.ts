import { requireUser, requireOwnOrder, canSeeFinance } from '../../../utils/auth'
import { useDb } from '../../../db/client'
import { id as parseId } from '../../../utils/validate'

/**
 * Журнал одного заказа: кто и что с ним делал. Тот же принцип разделения,
 * что и у order_finance_public — не отдельная защита в интерфейсе, а другой
 * запрос по роли.
 *
 * Расходы (entity = 'expense') менеджеру не идут: их сумма — тот же класс
 * данных, что spent и profit, а сообщение журнала «Расход 313 131 по
 * заказу...» несёт именно эту сумму текстом. Оплаты остаются: paid и due
 * менеджер и так видит в order_finance_public, отдельная запись о платеже
 * ничего сверх этого не раскрывает.
 */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const orderId = parseId(getRouterParam(event, 'id'), 'Заказ')
  const db = await useDb()
  await requireOwnOrder(db, user, orderId)

  const { rows } = await db.query(
    `select id, at, user_name, action, entity, summary
       from audit_log
      where order_id = $1
        and ($2 or entity <> 'expense')
      order by at desc`,
    [orderId, canSeeFinance(user.role)],
  )
  return rows
})
