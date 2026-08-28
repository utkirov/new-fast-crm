import { requireRole } from '../../utils/auth'
import { useDb } from '../../db/client'
import { text, textOrNull, pick, int, intOrNull, isoDateOrNull } from '../../utils/validate'
import { audit } from '../../utils/audit'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'director', 'manager')
  const body = await readBody(event)
  const director = user.role === 'director'

  const name = text(body?.name, 'Название')
  const db = await useDb()
  const { rows } = await db.query<{ id: string }>(
    `insert into clients (name, type, phone, inn, bank_details, lang,
                          start_amount, manual_discount, note,
                          telegram, referred_by, birthday, contact_name, contact_role)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::date,$13,$14) returning id`,
    [
      name,
      pick(body?.type, 'Тип', ['legal', 'person'] as const),
      textOrNull(body?.phone, 'Телефон', { max: 40 }),
      textOrNull(body?.inn, 'ИНН', { max: 20 }),
      textOrNull(body?.bank_details, 'Реквизиты', { max: 500 }),
      pick(body?.lang ?? 'ru', 'Язык', ['ru', 'uz'] as const),
      // Стартовое накопление и индивидуальная скидка — право директора.
      director ? int(body?.start_amount ?? 0, 'Оборот до системы') : 0,
      director ? intOrNull(body?.manual_discount, 'Индивидуальная скидка', { max: 100 }) : null,
      textOrNull(body?.note, 'Заметка', { max: 1000 }),
      textOrNull(body?.telegram, 'Телеграм', { max: 64 }),
      textOrNull(body?.referred_by, 'Кто привёл', { max: 200 }),
      isoDateOrNull(body?.birthday, 'День рождения'),
      textOrNull(body?.contact_name, 'Ответственное лицо', { max: 200 }),
      textOrNull(body?.contact_role, 'Роль', { max: 120 }),
    ],
  )
  const id = Number(rows[0]!.id)
  await audit(db, user, 'create', 'client', id, `Клиент ${name}`)
  return { id }
})
