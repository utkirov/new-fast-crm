import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import type { Db } from './types'

/**
 * Встроенная база: Postgres 17, собранный в WASM, внутри самого процесса.
 * Ни сервера, ни докера — `pnpm run dev` на чистом чекауте поднимает всё
 * одной командой, и тесты идут офлайн за секунды.
 *
 * Отсюда же её ограничения, которых нет у настоящего Postgres: один процесс
 * на каталог и обязательное закрытие при остановке. Оба живут здесь и никуда
 * дальше не протекают — в продакшене этого файла не будет вовсе.
 */

export interface PgliteOptions {
  /**
   * База приложения: занимает каталог блокировкой и закрывается по сигналу.
   *
   * Тесты создают по базе на файл во временных каталогах — им ни то, ни
   * другое не нужно. Блокировка там бессмысленна (каталоги и так разные),
   * а обработчик сигнала на каждую базу переполнил бы список слушателей
   * процесса.
   */
  standalone?: boolean
}

export async function createPgliteDb(dir: string, opts: PgliteOptions = {}): Promise<Db> {
  const standalone = opts.standalone ?? true
  const lockFile = `${dir}.lock`
  // Состояние блокировки — на экземпляр, а не на модуль: иначе вторая база
  // в том же процессе сняла бы чужую.
  let holdsLock = false

  /**
   * Каталог занимается файлом блокировки. Два процесса на одном каталоге
   * расходятся молча: у каждого свой кэш страниц, и сервер не увидит записей,
   * сделанных из CLI. Поэтому не «как-нибудь разберёмся», а отказ с объяснением.
   */
  function acquireLock() {
    try {
      const pid = Number(readFileSync(lockFile, 'utf8').trim())
      if (pid && pid !== process.pid) {
        let alive = true
        try { process.kill(pid, 0) } catch { alive = false }
        if (alive) {
          throw new Error(
            `База уже занята процессом ${pid}.\n` +
            'Встроенная база не работает из двух процессов сразу: остановите ' +
            'dev-сервер перед запуском db:migrate, db:seed или db:reset.',
          )
        }
        // процесса нет — блокировка осталась от падения, забираем себе
      }
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e
    }
    writeFileSync(lockFile, String(process.pid))
    holdsLock = true
  }

  function releaseLock() {
    if (!holdsLock) return
    try { rmSync(lockFile, { force: true }) } catch { /* каталог уже убран */ }
    holdsLock = false
  }

  mkdirSync(dir, { recursive: true })
  if (standalone) acquireLock()

  // Импорт динамический: так сборщик не тянет WASM-базу в бандл, когда
  // приложение работает на настоящем Postgres.
  const { PGlite } = await import('@electric-sql/pglite')
  const db = new PGlite(dir)
  await db.waitReady
  // «Сегодня» в проекте всегда ташкентское, см. app_today()
  await db.exec("set timezone = 'Asia/Tashkent';")

  let closed = false

  const api: Db = {
    async query(sql, params) {
      const r = await db.query(sql, params as unknown[])
      return { rows: r.rows as any[] }
    },
    exec: sql => db.exec(sql).then(() => undefined),
    transaction: fn => db.transaction(tx => fn({
      async query(sql, params) {
        const r = await tx.query(sql, params as unknown[])
        return { rows: r.rows as any[] }
      },
      exec: sql => tx.exec(sql).then(() => undefined),
    })) as Promise<any>,
    async close() {
      if (closed) return
      closed = true
      await db.close()
      releaseLock()
    },
  }

  /**
   * Чистое завершение обязательно, и вот почему.
   *
   * Без close() база уходит так же, как после падения, а Postgres при
   * аварийном старте поднимает последовательности до границы, записанной
   * в WAL, — блоками по 32 значения. На номерах заказов это видно клиенту:
   * INS-2026-0034, следующий INS-2026-0067, между ними ничего.
   *
   * SIGKILL перехватить нельзя, там пропуск остаётся возможен — но это
   * аварийная остановка, а не штатная.
   */
  if (standalone) {
    let closing = false
    const shutdown = async () => {
      if (closing) return
      closing = true
      try { await api.close() } catch { releaseLock() }
      process.exit(0)
    }
    process.once('SIGINT', shutdown)
    process.once('SIGTERM', shutdown)
    // На синхронном exit закрыться асинхронно уже нельзя — снимаем хотя бы блокировку.
    process.once('exit', releaseLock)
  }

  return api
}
