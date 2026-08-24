import { PGlite } from '@electric-sql/pglite'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

// Тесты подставляют свой каталог, чтобы не трогать базу разработки.
export const DATA_DIR = resolve(process.cwd(), process.env.INSAFF_DATA_DIR ?? '.data/insaff')
const LOCK_FILE = `${DATA_DIR}.lock`

let instance: PGlite | null = null
let ready: Promise<PGlite> | null = null
let holdsLock = false

/**
 * PGlite — встроенная однопроцессная база. Два процесса на одном каталоге
 * расходятся: каждый держит свой кэш страниц и не видит чужих записей.
 * Поэтому каталог занимается блокировкой, а не «как-нибудь разберёмся».
 */
function acquireLock() {
  try {
    const raw = readFileSync(LOCK_FILE, 'utf8').trim()
    const pid = Number(raw)
    if (pid && pid !== process.pid) {
      let alive = true
      try { process.kill(pid, 0) } catch { alive = false }
      if (alive) {
        throw new Error(
          `База ${DATA_DIR} уже занята процессом ${pid}.\n` +
          'PGlite не умеет работать из двух процессов сразу: остановите dev-сервер ' +
          'перед запуском db:migrate, db:seed или db:reset.',
        )
      }
      // процесса нет — блокировка осталась от падения, забираем себе
    }
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e
  }
  writeFileSync(LOCK_FILE, String(process.pid))
  holdsLock = true
}

function releaseLock() {
  if (!holdsLock) return
  try { rmSync(LOCK_FILE, { force: true }) } catch { /* каталог уже убран */ }
  holdsLock = false
}

/**
 * Единственное соединение с базой на весь процесс.
 * Запросы выстраиваются в очередь — при пяти пользователях это не проблема,
 * но длинных транзакций надо избегать.
 */
export function useDb(): Promise<PGlite> {
  if (!ready) {
    ready = (async () => {
      mkdirSync(DATA_DIR, { recursive: true })
      acquireLock()
      const db = new PGlite(DATA_DIR)
      await db.waitReady
      // «Сегодня» в проекте всегда ташкентское, см. app_today()
      await db.exec("set timezone = 'Asia/Tashkent';")
      instance = db
      return db
    })()
  }
  return ready
}

export async function closeDb() {
  if (instance) {
    await instance.close()
    instance = null
    ready = null
  }
  releaseLock()
}

let closing = false

/**
 * Чистое завершение обязательно, и вот почему.
 *
 * Без close() PGlite уходит так же, как после падения, а Postgres при аварийном
 * старте поднимает последовательности до границы, записанной в WAL. Записывается
 * она блоками по 32 значения — значит, после каждого нечистого перезапуска
 * последовательность прыгает вперёд на 32. На номерах заказов это видно клиенту:
 * INS-2026-0034, следующий INS-2026-0067, между ними ничего нет.
 *
 * SIGKILL перехватить нельзя, поэтому пропуски остаются возможны — но при
 * нормальной остановке сервера их больше нет.
 */
async function shutdown() {
  if (closing) return
  closing = true
  try {
    await closeDb()
  } catch {
    releaseLock()
  }
  process.exit(0)
}

process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
// На синхронном exit закрыться асинхронно уже нельзя — снимаем хотя бы блокировку.
process.once('exit', releaseLock)
