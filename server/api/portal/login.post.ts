import { verify } from '@node-rs/argon2'
import { useDb } from '../../db/client'

/**
 * Вход в кабинет клиента: телефон и пароль.
 *
 * Телефон приводится к цифрам — форма может прислать его с маской, а в базе
 * лежит вычисляемый `phone_digits`. Иначе «+998 90 123-45-67» не сошлось бы
 * с «998901234567», и клиент решил бы, что пароль неверный.
 */
export default defineEventHandler(async (event) => {
  const body = await readBody<{ phone?: string, password?: string }>(event)
  const digits = String(body?.phone ?? '').replace(/\D/g, '')
  const password = String(body?.password ?? '')

  if (!digits || !password) {
    throw createError({ statusCode: 400, message: 'Введите телефон и пароль' })
  }

  const db = await useDb()
  const { rows } = await db.query<{ id: string, name: string, password_hash: string, active: boolean }>(
    `select id, name, password_hash, active from clients
      where phone_digits = $1 and password_hash is not null`,
    [digits],
  )

  const found = rows[0]
  // Один текст на «нет такого телефона» и «неверный пароль»: иначе форма
  // подсказывает, чьи номера заведены в системе.
  const deny = () => createError({ statusCode: 401, message: 'Неверный телефон или пароль' })
  if (!found || !found.active) throw deny()
  if (!(await verify(found.password_hash, password))) throw deny()

  // Никакого `user` в сессии: с ним клиент прошёл бы служебные роуты.
  await setUserSession(event, { client: { id: Number(found.id), name: found.name } })
  return { ok: true }
})
