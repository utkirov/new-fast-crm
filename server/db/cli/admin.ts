import { hash } from '@node-rs/argon2'
import { useDb, closeDb } from '../client'
import { run } from './run'

/**
 * Первый настоящий пользователь. Нужен там, где демо-учёток нет, — то есть
 * в любой базе, кроме встроенной.
 *
 * Логин и пароль приходят переменными окружения, а не аргументами командной
 * строки: аргументы видны в списке процессов и оседают в истории оболочки.
 *
 *   INSAFF_ADMIN_LOGIN=ivan INSAFF_ADMIN_NAME="Иван Петров"  *   INSAFF_ADMIN_PASSWORD=... pnpm run db:admin
 *
 * Роль по умолчанию — директор: это первая учётка, и заводить остальных
 * будет уже она через интерфейс настроек.
 */
const MIN_PASSWORD = 8

await run(async () => {
  const login = String(process.env.INSAFF_ADMIN_LOGIN ?? '').trim()
  const password = String(process.env.INSAFF_ADMIN_PASSWORD ?? '')
  const name = String(process.env.INSAFF_ADMIN_NAME ?? '').trim() || login
  const role = String(process.env.INSAFF_ADMIN_ROLE ?? 'director').trim()

  if (!login || !password) {
    throw new Error(
      'Нужны INSAFF_ADMIN_LOGIN и INSAFF_ADMIN_PASSWORD. Пример: '
      + 'INSAFF_ADMIN_LOGIN=ivan INSAFF_ADMIN_PASSWORD=... pnpm run db:admin',
    )
  }
  if (password.length < MIN_PASSWORD) {
    throw new Error(`Пароль короче ${MIN_PASSWORD} символов`)
  }
  if (!['director', 'finance', 'manager'].includes(role)) {
    throw new Error(`Неизвестная роль: ${role}`)
  }

  const db = await useDb()
  const { rows } = await db.query<{ id: string }>(
    `insert into users (login, password_hash, name, role) values ($1,$2,$3,$4)
     on conflict (login) do update set password_hash = excluded.password_hash,
                                       name = excluded.name, role = excluded.role,
                                       active = true
     returning id`,
    [login, await hash(password), name, role],
  )
  console.log(`Пользователь ${login} (${role}) готов, id ${rows[0]!.id}`)
  await closeDb()
})
