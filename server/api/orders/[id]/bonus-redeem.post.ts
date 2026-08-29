import { requireRole, requireOwnOrder } from '../../../utils/auth'
import { useDb } from '../../../db/client'
import { int, id as parseId } from '../../../utils/validate'
import { audit } from '../../../utils/audit'
import { money } from '../../../../shared/format'

/**
 * Списание бонуса — доступно тем же, кто ведёт заказ, а не только финансам:
 * заказчик прямо попросил менеджера в их числе, хотя вкладку «Финансы»
 * менеджер по-прежнему не видит. Бонус — не расход и не оплата, поэтому
 * своя, более широкая роль, а не requireRole(director, finance), как
 * у payments/expenses.
 *
 * select ... for update держит строку клиента: два одновременных списания
 * по одному клиенту иначе оба прочли бы один и тот же баланс и вместе
 * ушли бы в минус — на PGlite гонки нет (одно соединение), но на Supabase
 * запросы идут из пула, и это уже настоящий риск.
 *
 * И баланс, и due читаются ПОСЛЕ лока, не до него. due до лока — тот же
 * баг в других словах: два клика по «Списать максимум» на одном заказе
 * оба прочитали бы старый due, оба прошли бы проверку и вместе увели
 * остаток в минус, хотя баланс бы это заметил.
 */
export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'director', 'finance', 'manager')
  const orderId = parseId(getRouterParam(event, 'id'), 'Заказ')
  const body = await readBody(event)
  const db = await useDb()
  await requireOwnOrder(db, user, orderId)

  const amount = int(body?.amount, 'Сумма', { min: 1 })

  const id = await db.transaction(async (tx) => {
    const clientRow = (await tx.query<{ client_id: string }>(
      'select client_id from orders where id = $1', [orderId],
    )).rows[0]
    if (!clientRow) throw createError({ statusCode: 404, message: 'Заказ не найден' })
    const clientId = Number(clientRow.client_id)

    await tx.query('select id from clients where id = $1 for update', [clientId])

    const fresh = (await tx.query<{ due: string, balance: string }>(
      `select f.due, b.balance
         from order_finance f, client_bonus b
        where f.id = $1 and b.id = $2`,
      [orderId, clientId],
    )).rows[0]!
    const due = Number(fresh.due)
    const balance = Number(fresh.balance)

    if (amount > balance) {
      throw createError({ statusCode: 400, message: `На счету клиента только ${money(balance)} бонуса` })
    }
    if (amount > due) {
      throw createError({ statusCode: 400, message: `По заказу осталось внести только ${money(due)}` })
    }

    const { rows } = await tx.query<{ id: string }>(
      `insert into bonus_redemptions (order_id, client_id, amount, created_by)
       values ($1, $2, $3, $4) returning id`,
      [orderId, clientId, amount, user.id],
    )
    return Number(rows[0]!.id)
  })

  await audit(db, user, 'create', 'bonus_redemption', id,
    `Списан бонус ${money(amount)} по заказу ${orderId}`, orderId)

  return { id }
})
