/**
 * Маски полей. Форматируют по мере ввода и оставляют значение пригодным
 * для отправки: сервер терпит пробелы в числах (validate.ts их снимает),
 * поэтому маска денег не мешает сохранению.
 */

/** +998 90 123-45-67 — узбекский номер, девять цифр после кода страны. */
export function maskPhone(v: string): string {
  const d = String(v).replace(/\D/g, '').replace(/^998/, '').slice(0, 9)
  if (!d) return ''
  let s = '+998 ' + d.slice(0, 2)
  if (d.length > 2) s += ' ' + d.slice(2, 5)
  if (d.length > 5) s += '-' + d.slice(5, 7)
  if (d.length > 7) s += '-' + d.slice(7, 9)
  return s
}

/** @username: Telegram допускает только латиницу, цифры и подчёркивание. */
export function maskTelegram(v: string): string {
  const s = String(v).replace(/[^A-Za-z0-9_]/g, '').slice(0, 32)
  return s ? '@' + s : ''
}

/** ИНН юрлица в Узбекистане — девять цифр. */
export const maskInn = (v: string) => String(v).replace(/\D/g, '').slice(0, 9)

/** Деньги: только цифры, разряды пробелами. Копеек в проекте нет. */
export function maskMoney(v: string): string {
  const d = String(v).replace(/\D/g, '').replace(/^0+(?=\d)/, '')
  return d ? new Intl.NumberFormat('ru-RU').format(Number(d)) : ''
}

/** Количество может быть дробным — широкоформат считается в м². */
export const maskQty = (v: string) =>
  String(v).replace(/[^\d.,]/g, '').replace(',', '.').replace(/(\..*)\./g, '$1')

/**
 * Обратная маске: снимает пробелы разрядов и запятую, чтобы посчитать на
 * клиенте. Повторяет clean() из server/utils/validate.ts — разряды ставит
 * Intl, а он разделяет неразрывным пробелом, и Number() на нём спотыкается.
 */
export const unmask = (v: unknown) =>
  Number(String(v ?? '').replace(/[\s\u00A0]/g, '').replace(',', '.')) || 0

/** Процент 0–100 без ведущих нулей. */
export function maskPercent(v: string): string {
  const d = String(v).replace(/\D/g, '').slice(0, 3)
  if (!d) return ''
  return String(Math.min(100, Number(d)))
}
