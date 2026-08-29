import { requireUser } from '../../utils/auth'
import { useDb } from '../../db/client'
import { id as parseId } from '../../utils/validate'

export default defineEventHandler(async (event) => {
  await requireUser(event)
  const clientId = parseId(getRouterParam(event, 'id'), 'Клиент')
  const db = await useDb()

  // Колонки поимённо, а не c.*: с появлением кабинета в таблице лежит
  // password_hash, и звёздочка вынесла бы его в ответ всем ролям.
  // Наружу идёт только признак «доступ выдан».
  const { rows } = await db.query(
    `select c.id, c.name, c.type, c.phone, c.telegram, c.referred_by, c.birthday,
            c.contact_name, c.contact_role, c.inn, c.bank_details, c.lang,
            c.start_amount, c.manual_discount, c.note, c.active, c.created_at,
            (c.password_hash is not null) as portal,
            s.accumulated, client_discount(c.id) as discount,
            b.earned as bonus_earned, b.spent as bonus_spent, b.balance as bonus_balance
       from clients c
       join client_stats s on s.id = c.id
       join client_bonus b on b.id = c.id
      where c.id = $1`,
    [clientId],
  )
  if (!rows[0]) throw createError({ statusCode: 404, message: 'Клиент не найден' })
  return rows[0]
})
