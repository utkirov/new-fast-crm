import { createError } from 'h3'

/**
 * Разбор тела запроса. Всё, что приходит от клиента, проходит здесь:
 * форма может прислать что угодно, а CHECK-ограничения базы отвечают
 * стектрейсом, который пользователю не покажешь.
 */
const bad = (message: string) => createError({ statusCode: 400, message })

interface TextOpts { max?: number, required?: boolean }

/**
 * Число из поля с маской: пробелы-разделители разрядов (в том числе неразрывные)
 * приходят из интерфейса, запятая — с русской раскладки.
 */
const clean = (v: unknown) =>
  String(v ?? '').replace(/[\s  ]/g, '').replace(',', '.').trim()

export function text(v: unknown, field: string, opts: TextOpts = {}): string {
  const s = String(v ?? '').trim()
  if (!s) throw bad(`Заполните поле «${field}»`)
  if (s.length > (opts.max ?? 300)) throw bad(`«${field}»: не длиннее ${opts.max ?? 300} символов`)
  return s
}

/** То же, но пустое значение допустимо и превращается в null. */
export function textOrNull(v: unknown, field: string, opts: TextOpts = {}): string | null {
  const s = String(v ?? '').trim()
  return s ? text(s, field, opts) : null
}

export function pick<T extends string>(v: unknown, field: string, allowed: readonly T[]): T {
  const s = String(v ?? '')
  if (!(allowed as readonly string[]).includes(s)) throw bad(`«${field}»: недопустимое значение`)
  return s as T
}

interface NumOpts { min?: number, max?: number }

/** Деньги и проценты — целые. Формы шлют строки, поэтому приводим сами. */
export function int(v: unknown, field: string, opts: NumOpts = {}): number {
  const { min = 0, max = 99_999_999_999_999 } = opts
  const n = Number(clean(v))
  if (!Number.isFinite(n)) throw bad(`«${field}»: нужно число`)
  if (!Number.isInteger(n)) throw bad(`«${field}»: нужно целое число, без копеек`)
  if (n < min || n > max) throw bad(`«${field}»: допустимо от ${min} до ${max}`)
  return n
}

export function intOrNull(v: unknown, field: string, opts: NumOpts = {}): number | null {
  const s = String(v ?? '').trim()
  return s === '' ? null : int(s, field, opts)
}

/** Количество бывает дробным: широкоформат считается в м². */
export function dec(v: unknown, field: string, opts: NumOpts = {}): number {
  const { min = 0, max = 999_999_999 } = opts
  const n = Number(clean(v))
  if (!Number.isFinite(n)) throw bad(`«${field}»: нужно число`)
  if (n < min || n > max) throw bad(`«${field}»: допустимо от ${min} до ${max}`)
  return Math.round(n * 1000) / 1000
}

/** Дата в виде ГГГГ-ММ-ДД — ровно так её отдаёт <input type="date">. */
export function isoDate(v: unknown, field: string): string {
  const s = String(v ?? '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw bad(`«${field}»: нужна дата`)
  return s
}

/**
 * То же, но пустое значение допустимо: null означает «поставь значение
 * по умолчанию» — для оплат и расходов это app_today() в самом запросе.
 * Пустую строку в ::date отдавать нельзя, Postgres ответит стектрейсом.
 */
export function isoDateOrNull(v: unknown, field: string): string | null {
  const s = String(v ?? '').trim()
  return s === '' ? null : isoDate(s, field)
}

export function id(v: unknown, field = 'Идентификатор'): number {
  const n = Number(v)
  if (!Number.isInteger(n) || n <= 0) throw bad(`«${field}»: неверный идентификатор`)
  return n
}

/** Ссылка, которой может не быть: пустая строка и null — это «не выбрано». */
export function idOrNull(v: unknown, field = 'Идентификатор'): number | null {
  if (v === null || v === undefined || String(v).trim() === '') return null
  return id(v, field)
}

/** Фото позиции — data URL, сжатый клиентом. Пусто — фото нет. */
export function imageOrNull(v: unknown, field = 'Фото'): string | null {
  const s = String(v ?? '').trim()
  if (!s) return null
  if (!s.startsWith('data:image/')) throw bad(`«${field}»: нужен файл изображения`)
  if (s.length > 2_000_000) throw bad(`«${field}»: файл слишком большой`)
  return s
}

/** Список цветов позиции — свободные короткие строки без дублей. */
export function colorList(v: unknown, field = 'Цвета'): string[] {
  if (v === undefined || v === null) return []
  if (!Array.isArray(v)) throw bad(`«${field}»: список цветов передан неверно`)
  const list = v.map(x => String(x ?? '').trim()).filter(Boolean)
  if (list.length > 20) throw bad(`«${field}»: не больше 20 цветов`)
  for (const c of list) if (c.length > 30) throw bad(`«${field}»: название цвета длиннее 30 символов`)
  return [...new Set(list)]
}
