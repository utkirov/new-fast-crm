import dayjs from 'dayjs'

const nf = new Intl.NumberFormat('ru-RU')

/** 445500 -> «445 500 сум». Копеек в проекте нет. */
export const money = (v: number | string | null | undefined) =>
  v === null || v === undefined || v === '' ? '—' : `${nf.format(Math.round(Number(v)))} сум`

/** Число без суффикса — для колонок, где «сум» стоит в шапке. */
export const num = (v: number | string | null | undefined, digits = 0) =>
  v === null || v === undefined || v === ''
    ? '—'
    : new Intl.NumberFormat('ru-RU', { maximumFractionDigits: digits }).format(Number(v))

/** Дата в интерфейсе всегда ДД.ММ.ГГГГ. */
export const date = (v: string | Date | null | undefined) =>
  v ? dayjs(v).format('DD.MM.YYYY') : '—'

export const percent = (v: number | null | undefined) =>
  v === null || v === undefined ? '—' : `${v}%`
