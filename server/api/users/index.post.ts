import { hash } from '@node-rs/argon2'
import { requireRole } from '../../utils/auth'
import { useDb } from '../../db/client'
import { text, pick } from '../../utils/validate'
import { audit } from '../../utils/audit'
import { ROLE_NAMES } from '../../../shared/types'

const MIN_PASSWORD = 8

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'director')
  const body = await readBody(event)

  const login = text(body?.login, 'Логин', { max: 40 }).toLowerCase()
  const name = text(body?.name, 'Имя')
  const role = pick(body?.role, 'Роль', ['director', 'finance', 'manager'] as const)
  const password = String(body?.password ?? '')
  if (password.length < MIN_PASSWORD) {
    throw createError({ statusCode: 400, message: `Пароль короче ${MIN_PASSWORD} символов` })
  }

  const db = await useDb()
  const taken = (await db.query('select 1 from users where login = $1', [login])).rows[0]
  if (taken) throw createError({ statusCode: 400, message: `Логин «${login}» уже занят` })

  const { rows } = await db.query<{ id: string }>(
    'insert into users (login, password_hash, name, role) values ($1,$2,$3,$4) returning id',
    [login, await hash(password), name, role],
  )
  const id = Number(rows[0]!.id)
  await audit(db, user, 'create', 'user', id, `Пользователь ${name} (${login}), ${ROLE_NAMES[role]}`)
  return { id }
})
