import { resolve } from 'node:path'
import type { Db } from './types'

/**
 * Одно соединение с базой на процесс — какое именно, решает окружение.
 *
 * Есть `DATABASE_URL` — работаем с настоящим Postgres (Supabase). Нет —
 * поднимаем встроенную базу в каталоге проекта: `pnpm run dev` на чистом
 * чекауте по-прежнему заводится одной командой, и тесты идут офлайн.
 *
 * Разница между движками спрятана за интерфейсом Db, а он узкий намеренно:
 * запрос, пачка инструкций, транзакция. Чем он меньше, тем меньше расхождение
 * между тем, на чём идут тесты, и тем, на чём работает продакшен.
 */

// Тесты подставляют свой каталог, чтобы не трогать базу разработки.
export const DATA_DIR = resolve(process.cwd(), process.env.INSAFF_DATA_DIR ?? '.data/insaff')

/**
 * Строка подключения. У Supabase их две, и нужна именно пулерная
 * (Supavisor, порт 6543, transaction-режим): экземпляров приложения
 * несколько, и прямое подключение к 5432 упрётся в max_connections.
 */
const url = () => process.env.DATABASE_URL || process.env.NUXT_DATABASE_URL || ''

let instance: Db | null = null
let ready: Promise<Db> | null = null

export function useDb(): Promise<Db> {
  if (!ready) {
    ready = (async () => {
      const dsn = url()
      if (!dsn && process.env.NETLIFY) {
        // На площадке встроенной базы нет физически: она исключена из
        // бандла. Пустой DATABASE_URL здесь — не «работаем локально»,
        // а забытая переменная окружения, и молчать об этом нельзя.
        throw new Error(
          'DATABASE_URL не задан. В облаке приложение работает только с внешним '
          + 'Postgres — добавьте строку подключения в переменные окружения.',
        )
      }
      const db = dsn
        ? (await import('./driver-pg')).createPgDb(dsn)
        : await (await import('./driver-pglite')).createPgliteDb(DATA_DIR)
      instance = db
      return db
    })()
  }
  return ready
}

export async function closeDb() {
  if (!instance) return
  const db = instance
  instance = null
  ready = null
  await db.close()
}

/** На каком движке работаем — нужно раннеру миграций и сообщениям CLI. */
export const isEmbedded = () => !url()
