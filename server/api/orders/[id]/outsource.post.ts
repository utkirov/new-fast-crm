import { requireRole } from '../../../utils/auth'
import { useDb } from '../../../db/client'
import { id as parseId } from '../../../utils/validate'
import { audit } from '../../../utils/audit'
import { money } from '../../../../shared/format'

/**
 * Расход по аутсорсу из состава заказа.
 *
 * Часть каталога печатает подрядчик: у позиции есть закупочная цена, и
 * расход по ней — это просто сумма состава по закупке. Считать её в уме
 * при семи тиражах никто не станет, а без расхода заказ показывает
 * стопроцентную прибыль.
 *
 * Запись одна и перезаписывается: состав правят, и второй кнопкой должен
 * получаться пересчёт, а не второй расход рядом с первым.
 */
const NOTE = 'Аутсорс по составу'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'director', 'finance')
  const orderId = parseId(getRouterParam(event, 'id'), 'Заказ')
  const db = await useDb()

  // Аутсорс — явный флаг позиции (is_outsource), а не «есть закупочная цена»:
  // у своих позиций тоже может быть себестоимость (бумага, краска), и она
  // в этот расход попадать не должна.
  const { rows } = await db.query<{ amount: string | null, lines: number }>(
    `select sum(round(cost_for(i.price_item_id, i.qty) * i.qty)) as amount,
            count(*) filter (where cost_for(i.price_item_id, i.qty) is not null)::int as lines
       from order_items i
       join price_items p on p.id = i.price_item_id and p.is_outsource
      where i.order_id = $1`,
    [orderId],
  )
  const amount = Number(rows[0]?.amount ?? 0)
  const lines = Number(rows[0]?.lines ?? 0)

  if (!amount) {
    throw createError({
      statusCode: 400,
      message: 'В составе нет позиций подрядчика — расход по аутсорсу считать не из чего',
    })
  }

  const id = await db.transaction(async (tx) => {
    await tx.query(
      `delete from expenses where order_id = $1 and category = 'outsource' and note = $2`,
      [orderId, NOTE],
    )
    const ins = await tx.query<{ id: string }>(
      `insert into expenses (order_id, date, category, amount, note, created_by)
       values ($1, app_today(), 'outsource', $2, $3, $4) returning id`,
      [orderId, amount, NOTE, user.id],
    )
    return Number(ins.rows[0]!.id)
  })

  await audit(db, user, 'create', 'expense', id,
    `Аутсорс по составу заказа ${orderId}: ${money(amount)} за ${lines} позиц.`, orderId)
  return { id, amount, lines }
})
