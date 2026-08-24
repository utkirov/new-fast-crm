import { requireRole } from '../../utils/auth'
import { useDb } from '../../db/client'
import { text, textOrNull, pick, int, intOrNull, id as parseId } from '../../utils/validate'

const DIRECTOR_ONLY = ['start_amount', 'manual_discount'] as const

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'director', 'manager')
  const clientId = parseId(getRouterParam(event, 'id'), 'Клиент')
  const body = await readBody(event)
  const director = user.role === 'director'

  // Молча игнорировать чужие поля хуже, чем отказать: менеджер решит, что сохранилось.
  if (!director && DIRECTOR_ONLY.some(k => body?.[k] !== undefined)) {
    throw createError({
      statusCode: 403,
      message: 'Оборот до системы и индивидуальную скидку меняет только директор',
    })
  }

  const db = await useDb()
  const { rows } = await db.query(
    `update clients set
       name = $2, type = $3, phone = $4, inn = $5, bank_details = $6, lang = $7,
       note = $8, active = $9,
       start_amount    = coalesce($10, start_amount),
       manual_discount = case when $11 then $12 else manual_discount end
     where id = $1
     returning id`,
    [
      clientId,
      text(body?.name, 'Название'),
      pick(body?.type, 'Тип', ['legal', 'person'] as const),
      textOrNull(body?.phone, 'Телефон', { max: 40 }),
      textOrNull(body?.inn, 'ИНН', { max: 20 }),
      textOrNull(body?.bank_details, 'Реквизиты', { max: 500 }),
      pick(body?.lang ?? 'ru', 'Язык', ['ru', 'uz'] as const),
      textOrNull(body?.note, 'Заметка', { max: 1000 }),
      body?.active !== false,
      director ? int(body?.start_amount ?? 0, 'Оборот до системы') : null,
      director,
      director ? intOrNull(body?.manual_discount, 'Индивидуальная скидка', { max: 100 }) : null,
    ],
  )
  if (!rows[0]) throw createError({ statusCode: 404, message: 'Клиент не найден' })
  return { ok: true }
})
