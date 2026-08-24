import { verify } from '@node-rs/argon2'
import { useDb } from '../../db/client'
import type { SessionUser } from '../../../shared/types'

export default defineEventHandler(async (event) => {
  const body = await readBody<{ login?: string, password?: string }>(event)
  const login = String(body?.login ?? '').trim()
  const password = String(body?.password ?? '')

  if (!login || !password) {
    throw createError({ statusCode: 400, message: 'Введите логин и пароль' })
  }

  const db = await useDb()
  const { rows } = await db.query<{
    id: number, login: string, name: string, role: SessionUser['role'],
    password_hash: string, active: boolean
  }>('select id, login, name, role, password_hash, active from users where login = $1', [login])

  const found = rows[0]
  // Один и тот же текст на «нет такого логина» и «неверный пароль»:
  // иначе форма подсказывает, какие логины существуют.
  const deny = () => createError({ statusCode: 401, message: 'Неверный логин или пароль' })
  if (!found || !found.active) throw deny()
  if (!(await verify(found.password_hash, password))) throw deny()

  await setUserSession(event, {
    user: { id: found.id, login: found.login, name: found.name, role: found.role },
  })
  return { ok: true }
})
