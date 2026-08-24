import { hash } from '@node-rs/argon2'
import { requireRole } from '../../utils/auth'
import { useDb } from '../../db/client'
import { text, pick, id as parseId } from '../../utils/validate'
import { audit } from '../../utils/audit'
import { ROLE_NAMES } from '../../../shared/types'

const MIN_PASSWORD = 8

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'director')
  const userId = parseId(getRouterParam(event, 'id'), 'Пользователь')
  const body = await readBody(event)

  const name = text(body?.name, 'Имя')
  const role = pick(body?.role, 'Роль', ['director', 'finance', 'manager'] as const)
  const active = body?.active !== false
  const password = String(body?.password ?? '')

  // Директор не должен запереть сам себя: снять с себя роль или отключить себя
  // можно только чужими руками, иначе в системе не останется никого с правами.
  if (userId === user.id && (role !== 'director' || !active)) {
    throw createError({
      statusCode: 400,
      message: 'Нельзя снять права или отключить самого себя — попросите другого директора',
    })
  }

  if (password && password.length < MIN_PASSWORD) {
    throw createError({ statusCode: 400, message: `Пароль короче ${MIN_PASSWORD} символов` })
  }

  const db = await useDb()
  const { rows } = await db.query<{ login: string }>(
    `update users set name = $2, role = $3, active = $4,
       password_hash = coalesce($5, password_hash)
     where id = $1 returning login`,
    [userId, name, role, active, password ? await hash(password) : null],
  )
  const target = rows[0]
  if (!target) throw createError({ statusCode: 404, message: 'Пользователь не найден' })

  const what = [
    `${name} (${target.login}), ${ROLE_NAMES[role]}`,
    active ? null : 'отключён',
    password ? 'сменён пароль' : null,
  ].filter(Boolean).join(', ')
  await audit(db, user, 'update', 'user', userId, what)
  return { ok: true }
})
