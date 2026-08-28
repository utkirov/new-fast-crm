import { hash } from '@node-rs/argon2'
import { requireRole } from '../../../utils/auth'
import { useDb } from '../../../db/client'
import { id as parseId } from '../../../utils/validate'
import { audit } from '../../../utils/audit'

const MIN_PASSWORD = 6

/**
 * Доступ клиента в кабинет выдаёт и отзывает директор.
 *
 * Самостоятельной регистрации нет: в локальной системе некому охранять
 * форму, которая заводит учётки по чужим номерам. Директор знает клиента
 * лично и передаёт пароль ему сам.
 *
 * Логин — телефон, поэтому без телефона доступ выдать нельзя: войти было бы
 * нечем. Порог пароля ниже, чем у сотрудников: клиент вводит его на телефоне
 * и в систему заходит раз в неделю, а данных за ним — только его собственные.
 */
export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'director')
  const clientId = parseId(getRouterParam(event, 'id'), 'Клиент')
  const body = await readBody<{ password?: string | null, revoke?: boolean }>(event)
  const db = await useDb()

  const { rows } = await db.query<{ name: string, phone_digits: string }>(
    'select name, phone_digits from clients where id = $1', [clientId],
  )
  const client = rows[0]
  if (!client) throw createError({ statusCode: 404, message: 'Клиент не найден' })

  if (body?.revoke) {
    await db.query('update clients set password_hash = null where id = $1', [clientId])
    await audit(db, user, 'update', 'client', clientId, `Доступ в кабинет отозван: ${client.name}`)
    return { portal: false }
  }

  const password = String(body?.password ?? '')
  if (password.length < MIN_PASSWORD) {
    throw createError({ statusCode: 400, message: `Пароль короче ${MIN_PASSWORD} символов` })
  }
  if (!client.phone_digits) {
    throw createError({
      statusCode: 400,
      message: 'У клиента не записан телефон — входить в кабинет будет нечем',
    })
  }

  try {
    await db.query('update clients set password_hash = $2 where id = $1',
      [clientId, await hash(password)])
  } catch (e) {
    // Уникальный индекс по цифрам телефона среди тех, у кого есть доступ.
    if (String((e as Error).message).includes('clients_portal_login')) {
      throw createError({
        statusCode: 400,
        message: 'Этот телефон уже открывает кабинет другого клиента',
      })
    }
    throw e
  }

  await audit(db, user, 'update', 'client', clientId, `Доступ в кабинет выдан: ${client.name}`)
  return { portal: true }
})
