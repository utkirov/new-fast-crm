const nf = new Intl.NumberFormat('ru-RU')

/** 445500 -> «445 500 сум». Копеек в проекте нет. numeric приходит из Postgres строкой. */
export const money = (v: number | string | null | undefined) =>
  v === null || v === undefined || v === '' ? '—' : `${nf.format(Math.round(Number(v)))} сум`

/** Число без суффикса — для колонок, где «сум» стоит в шапке, и для количеств. */
export const num = (v: number | string | null | undefined, digits = 0) =>
  v === null || v === undefined || v === ''
    ? '—'
    : new Intl.NumberFormat('ru-RU', { maximumFractionDigits: digits }).format(Number(v))

/**
 * Дата в интерфейсе всегда ДД.ММ.ГГГГ и всегда ташкентская.
 *
 * Часовой пояс задан явно, а не взят у браузера: PGlite отдаёт date объектом Date
 * на полночь UTC, а timestamptz — мгновением. Без Asia/Tashkent заказ, созданный
 * в час ночи по Ташкенту, показался бы вчерашним.
 */
const df = new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', year: 'numeric',
})
export const date = (v: string | Date | null | undefined) =>
  v ? df.format(new Date(v)) : '—'

/** Дата и время — для журнала: «кто, когда» без времени сузило бы вопрос. */
const dtf = new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit',
})
export const dateTime = (v: string | Date | null | undefined) =>
  v ? dtf.format(new Date(v)) : '—'

/** ГГГГ-ММ-ДД для <input type="date">. */
export const dateInput = (v: string | Date | null | undefined) =>
  v ? new Date(v).toISOString().slice(0, 10) : ''

export const percent = (v: number | null | undefined) =>
  v === null || v === undefined ? '—' : `${v}%`

/**
 * Дата из DatePicker в вид, который принимает сервер: ГГГГ-ММ-ДД.
 *
 * Компонент отдаёт Date в местном поясе, а toISOString переводит в UTC —
 * для Ташкента (+5) это откатило бы дату на день назад у всего, что раньше
 * пяти утра. Поэтому собираем строку из локальных полей.
 */
export function toIsoDate(v: Date | string | null | undefined): string {
  if (!v) return ''
  if (typeof v === 'string') return v.slice(0, 10)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${v.getFullYear()}-${p(v.getMonth() + 1)}-${p(v.getDate())}`
}

/** Обратно: строка ГГГГ-ММ-ДД в Date для DatePicker, без сдвига пояса. */
export function fromIsoDate(v: string | Date | null | undefined): Date | null {
  if (!v) return null
  if (v instanceof Date) return v
  const [y, m, d] = String(v).slice(0, 10).split('-').map(Number)
  return y && m && d ? new Date(y, m - 1, d) : null
}
