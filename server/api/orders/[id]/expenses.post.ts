import { requireRole } from '../../../utils/auth'
import { useDb } from '../../../db/client'
import { int, text, textOrNull, isoDateOrNull, id as parseId } from '../../../utils/validate'
import { audit } from '../../../utils/audit'
import { money } from '../../../../shared/format'

/** Расход привязан к заказу: общехозяйственных расходов в системе нет. */
export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'director', 'finance')
  const orderId = parseId(getRouterParam(event, 'id'), 'Заказ')
  const body = await readBody(event)
  const db = await useDb()

  const category = text(body?.category, 'Категория', { max: 32 })
  const amount = int(body?.amount, 'Сумма', { min: 1 })
  const date = isoDateOrNull(body?.date, 'Дата расхода')

  // Категория — справочник, а не свободный текст. Проверяем до вставки:
  // иначе нарушение внешнего ключа вернулось бы пятисоткой. Название нужно
  // ещё и журналу — «paper» читателю через год ничего не скажет.
  const categoryName = (await db.query<{ name: string }>(
    'select name from expense_categories where code = $1', [category],
  )).rows[0]?.name
  if (!categoryName) throw createError({ statusCode: 400, message: 'Такой категории расхода нет' })

  const { rows } = await db.query<{ id: string }>(
    `insert into expenses (order_id, date, category, amount, note, created_by)
     values ($1, coalesce($2::date, app_today()), $3, $4, $5, $6) returning id`,
    [
      orderId,
      date,
      category,
      amount,
      textOrNull(body?.note, 'Комментарий', { max: 500 }),
      user.id,
    ],
  )
  const id = Number(rows[0]!.id)
  await audit(db, user, 'create', 'expense', id,
    `Расход ${money(amount)} по заказу ${orderId}, ${categoryName}`, orderId)
  return { id }
})
