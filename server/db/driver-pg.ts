import pg, { Pool } from 'pg'
import type { Db, Tx } from './types'

/**
 * bigint приходит числом, а не строкой.
 *
 * node-postgres по умолчанию отдаёт int8 строкой — бережёт точность за
 * пределами 2^53. Встроенная база отдаёт число, и весь код написан под
 * это. Расхождение не абстрактное: защита «директор не снимает права сам
 * с себя» сравнивает id сессии с id из адреса, и `1 === '1'` молча давало
 * false — проверка переставала работать, оставаясь зелёной на тестах.
 *
 * Числа у нас — id и счётчики, до 2^53 им как до луны. Деньги это не
 * трогает: они numeric(14,0), и оба движка отдают их строкой, как и
 * рассчитывает код.
 */
pg.types.setTypeParser(pg.types.builtins.INT8, v => Number(v))

/**
 * date приходит строкой ГГГГ-ММ-ДД, а не объектом Date.
 *
 * По умолчанию node-postgres превращает date в полночь по поясу сервера.
 * Для срока заказа это мина: на машине восточнее Ташкента полночь 28-го
 * по местному — это ещё 27-е по ташкентскому, и срок показался бы на сутки
 * раньше. А по сроку считается просрочка.
 *
 * Строка неоднозначности не имеет вовсе: Intl с явным поясом разберёт её
 * одинаково где угодно, а toIsoDate и fromIsoDate уже умеют её принимать.
 */
pg.types.setTypeParser(pg.types.builtins.DATE, v => v)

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
 * Пояс задаётся параметром запуска соединения, а не отдельным запросом.
 *
 * Первая попытка была через pool.on('connect') — и это гонка: pg не ждёт
 * обработчик, и `set time zone` уходил параллельно с первым же настоящим
 * запросом. Драйвер честно ругался в лог. Параметр запуска применяется
 * сервером до того, как соединение отдадут в работу.
 *
 * Само по себе «сегодня» от сессионного пояса не зависит: в app_today()
 * Ташкент записан явно, а current_date в проекте запрещён. Пояс здесь —
 * второй рубеж, чтобы сессии не расходились между собой.
 */
const STARTUP_OPTIONS = '-c timezone=Asia/Tashkent'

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
    options: STARTUP_OPTIONS,
  })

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
