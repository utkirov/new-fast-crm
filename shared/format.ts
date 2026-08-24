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

/** ГГГГ-ММ-ДД для <input type="date">. */
export const dateInput = (v: string | Date | null | undefined) =>
  v ? new Date(v).toISOString().slice(0, 10) : ''

export const percent = (v: number | null | undefined) =>
  v === null || v === undefined ? '—' : `${v}%`
