import { requireRole, requireOwnOrder } from '../../../utils/auth'
import { useDb } from '../../../db/client'
import { int, id as parseId } from '../../../utils/validate'
import { audit } from '../../../utils/audit'

/**
 * Шаг ровно на одну позицию справочника — не на 10 в коде статуса:
 * когда появятся промежуточные статусы (22, 25), соседство задаст таблица,
 * а не арифметика. Направление проверяет сервер: база не знает, кто пришёл.
 */
export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'director', 'manager')
  const orderId = parseId(getRouterParam(event, 'id'), 'Заказ')
  const target = int((await readBody(event))?.status, 'Статус', { min: 1, max: 1000 })
  const db = await useDb()
  await requireOwnOrder(db, user, orderId)

  const current = (await db.query<{ status: number }>(
    'select status from orders where id = $1', [orderId],
  )).rows[0]
  if (!current) throw createError({ statusCode: 404, message: 'Заказ не найден' })

  const codes = (await db.query<{ code: number }>(
    'select code from order_statuses order by code',
  )).rows.map(r => Number(r.code))

  const from = codes.indexOf(Number(current.status))
  const to = codes.indexOf(target)
  if (to < 0) throw createError({ statusCode: 400, message: 'Такого статуса нет' })
  if (to === from) return { ok: true }

  if (Math.abs(to - from) !== 1) {
    throw createError({ statusCode: 400, message: 'Статус меняется только на один шаг' })
  }
  if (to < from && user.role !== 'director') {
    throw createError({ statusCode: 403, message: 'Вернуть заказ на шаг назад может только директор' })
  }

  await db.query('update orders set status = $2 where id = $1', [orderId, target])

  const names = (await db.query<{ code: number, name: string }>(
    'select code, name from order_statuses')).rows
  const nameOf = (c: number) => names.find(n => Number(n.code) === c)?.name ?? String(c)
  await audit(db, user, 'update', 'order', orderId,
    `Статус: ${nameOf(Number(current.status))} → ${nameOf(target)}`, orderId)
  return { ok: true }
})
