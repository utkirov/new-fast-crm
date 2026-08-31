import { unmask } from './mask'

/**
 * Сумма строки заказа. Округление на уровне строки — ровно так же, как
 * generated-колонка order_items.sum в базе: иначе сумма показанных строк
 * не сойдётся с показанным итогом.
 *
 * unmask(), а не Number() напрямую: price приходит из поля с маской —
 * «50 000» с неразрывным пробелом-разрядом, — и голый Number() на нём
 * спотыкается в NaN, а `|| 0` тихо превращал это в нулевую сумму строки.
 */
export const rowSum = (qty: unknown, price: unknown) =>
  Math.round(unmask(qty) * unmask(price))

/** Строка состава в форме. Цена и количество живут строками — их правят руками. */
export interface ItemRow {
  priceItemId: number | null
  qty: string
  price: string
  /** Ключ строки для DataTable: у новой позиции id ещё нет. */
  __i?: number
}

let seq = 0
export const newItemRow = (): ItemRow =>
  ({ priceItemId: null, qty: '1', price: '', __i: ++seq })

export const itemsSubtotal = (rows: ItemRow[]) =>
  rows.reduce((s, r) => s + rowSum(r.qty, r.price), 0)

/** То, что уходит на сервер: снапшоты названия и цены прайса он проставит сам. */
export const toItemsPayload = (rows: ItemRow[]) =>
  rows
    .filter(r => r.priceItemId && Number(r.qty) > 0)
    .map(r => ({ priceItemId: r.priceItemId, qty: r.qty, price: r.price }))

/**
 * Можно ли перевести заказ в этот статус. Возвращает код причины отказа
 * (текст — забота вызывающей стороны, у неё есть t()) или null.
 *
 * Сервер проверяет ровно то же самое и остаётся единственной защитой —
 * здесь правило повторено, чтобы объяснить отказ сразу, не гоняя запрос
 * ради 400. Соседство статусов берётся из справочника, а не из арифметики
 * по коду: промежуточные статусы встанут на 22 и 25, и шаг перестанет
 * равняться десяти.
 */
export type StatusMoveError = 'one-step' | 'director-only'

export function statusMoveError(
  codes: number[],
  from: number,
  to: number,
  canStepBack: boolean,
): StatusMoveError | null {
  const a = codes.indexOf(from)
  const b = codes.indexOf(to)
  if (a < 0 || b < 0 || a === b) return null
  if (Math.abs(b - a) !== 1) return 'one-step'
  if (b < a && !canStepBack) return 'director-only'
  return null
}

/**
 * Цена прайса для этого количества — повторяет SQL-функцию price_for:
 * самый большой подходящий тираж, иначе розница.
 *
 * Нужна форме состава: без неё метка отклонения сравнивала бы введённую цену
 * с розницей и горела бы на позициях, взятых из прайса по тиражу.
 * Источником правды остаётся сервер — он всё равно пишет свой снапшот.
 */
export function listPriceFor(
  item: { price: unknown, tiers?: { min_qty: unknown, price: unknown }[] } | undefined,
  qty: unknown,
): number | null {
  if (!item) return null
  const q = Number(qty)
  if (Number.isFinite(q)) {
    const fit = (item.tiers ?? [])
      .map(t => ({ min: Number(t.min_qty), price: Number(t.price) }))
      .filter(t => Number.isFinite(t.min) && t.min <= q)
      .sort((a, b) => b.min - a.min)[0]
    if (fit) return fit.price
  }
  return Number(item.price)
}
