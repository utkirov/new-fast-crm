import { Pool } from 'pg'
import type { Db, Tx } from './types'

/**
 * Настоящий Postgres — Supabase или любой другой.
 *
 * Ключевое отличие от встроенной базы: соединений много. Каждый экземпляр
 * приложения держит свой пул, поэтому подключаться нужно через пулер
 * Supabase (Supavisor, порт 6543) в transaction-режиме, а не напрямую к
 * базе на 5432. Прямое подключение упрётся в max_connections на первой же
 * нагрузке, и это самая частая ошибка связки «serverless + Postgres».
 */

/**
 * Пояс задаётся на каждом новом соединении, а не один раз при старте:
 * соединений теперь много, и первое же новое ушло бы с UTC.
 *
 * Сам app_today() от сессионного пояса не зависит — в нём Ташкент записан
 * явно. Но расхождение между соединениями недопустимо в принципе: правило
 * проекта — «сегодня» одно на всю систему.
 */
const TIMEZONE = "set time zone 'Asia/Tashkent'"

export function createPgDb(connectionString: string): Db {
  const pool = new Pool({
    connectionString,
    // Пулер Supabase уже держит очередь к базе — экземпляру приложения
    // много соединений ни к чему, а на serverless их вообще единицы.
    max: Number(process.env.NUXT_DB_POOL_MAX ?? 5),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    // Supabase требует TLS, но отдаёт сертификат своего центра — проверку
    // цепочки отключаем осознанно: канал шифруется, подмену узла ловит сам
    // Supabase по строке подключения с паролем.
    ssl: connectionString.includes('localhost') ? undefined : { rejectUnauthorized: false },
  })

  pool.on('connect', (client) => { void client.query(TIMEZONE) })
  // Без этого одна оборванная сессия роняет процесс: 'error' у пула — фатальный
  // ивент EventEmitter, если его никто не слушает.
  pool.on('error', err => console.error('[db] соединение потеряно:', err.message))

  return {
    async query(sql, params) {
      const r = await pool.query(sql, params as any[])
      return { rows: r.rows }
    },

    async exec(sql) {
      // Без параметров pg уходит в simple query protocol, а он единственный
      // принимает несколько инструкций разом — миграциям это и нужно.
      await pool.query(sql)
    },

    async transaction(fn) {
      const client = await pool.connect()
      try {
        await client.query('begin')
        const tx: Tx = {
          async query(sql, params) {
            const r = await client.query(sql, params as any[])
            return { rows: r.rows }
          },
          // Без параметров pg уходит в simple query protocol — единственный,
          // который принимает несколько инструкций разом.
          exec: async (sql) => { await client.query(sql) },
        }
        const out = await fn(tx)
        await client.query('commit')
        return out
      } catch (e) {
        try { await client.query('rollback') } catch { /* соединение уже мертво */ }
        throw e
      } finally {
        client.release()
      }
    },

    async close() {
      await pool.end()
    },
  }
}
