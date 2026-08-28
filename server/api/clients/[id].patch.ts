import { requireRole } from '../../utils/auth'
import { useDb } from '../../db/client'
import { text, textOrNull, pick, int, intOrNull, isoDateOrNull, id as parseId } from '../../utils/validate'
import { audit } from '../../utils/audit'
import { money } from '../../../shared/format'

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

  const name = text(body?.name, 'Название')
  const startAmount = director ? int(body?.start_amount ?? 0, 'Оборот до системы') : null
  const manualDiscount = director
    ? intOrNull(body?.manual_discount, 'Индивидуальная скидка', { max: 100 })
    : null

  const db = await useDb()
  const before = (await db.query<{ start_amount: string, manual_discount: number | null }>(
    'select start_amount, manual_discount from clients where id = $1', [clientId],
  )).rows[0]
  if (!before) throw createError({ statusCode: 404, message: 'Клиент не найден' })

  const { rows } = await db.query(
    `update clients set
       name = $2, type = $3, phone = $4, inn = $5, bank_details = $6, lang = $7,
       note = $8, active = $9,
       telegram = $13, referred_by = $14, birthday = $15::date,
       contact_name = $16, contact_role = $17,
       start_amount    = coalesce($10, start_amount),
       manual_discount = case when $11 then $12 else manual_discount end
     where id = $1
     returning id`,
    [
      clientId,
      name,
      pick(body?.type, 'Тип', ['legal', 'person'] as const),
      textOrNull(body?.phone, 'Телефон', { max: 40 }),
      textOrNull(body?.inn, 'ИНН', { max: 20 }),
      textOrNull(body?.bank_details, 'Реквизиты', { max: 500 }),
      pick(body?.lang ?? 'ru', 'Язык', ['ru', 'uz'] as const),
      textOrNull(body?.note, 'Заметка', { max: 1000 }),
      body?.active !== false,
      startAmount,
      director,
      manualDiscount,
      textOrNull(body?.telegram, 'Телеграм', { max: 64 }),
      textOrNull(body?.referred_by, 'Кто привёл', { max: 200 }),
      isoDateOrNull(body?.birthday, 'День рождения'),
      textOrNull(body?.contact_name, 'Ответственное лицо', { max: 200 }),
      textOrNull(body?.contact_role, 'Роль', { max: 120 }),
    ],
  )
  if (!rows[0]) throw createError({ statusCode: 404, message: 'Клиент не найден' })

  // Скидку и стартовое накопление логируем отдельно: это деньги, а не реквизиты.
  const changes = [`Клиент ${name}`]
  if (director && Number(before.start_amount) !== startAmount) {
    changes.push(`оборот до системы: ${money(before.start_amount)} → ${money(startAmount)}`)
  }
  if (director && before.manual_discount !== manualDiscount) {
    const was = before.manual_discount === null ? 'по уровню' : `${before.manual_discount}%`
    const now = manualDiscount === null ? 'по уровню' : `${manualDiscount}%`
    changes.push(`индивидуальная скидка: ${was} → ${now}`)
  }
  await audit(db, user, 'update', 'client', clientId, changes.join(', '))
  return { ok: true }
})
