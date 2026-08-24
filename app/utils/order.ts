/**
 * Сумма строки заказа. Округление на уровне строки — ровно так же, как
 * generated-колонка order_items.sum в базе: иначе сумма показанных строк
 * не сойдётся с показанным итогом.
 */
export const rowSum = (qty: unknown, price: unknown) =>
  Math.round((Number(qty) || 0) * (Number(price) || 0))

/** Строка состава в форме. Цена и количество живут строками — их правят руками. */
export interface ItemRow {
  priceItemId: number | null
  qty: string
  price: string
}

export const itemsSubtotal = (rows: ItemRow[]) =>
  rows.reduce((s, r) => s + rowSum(r.qty, r.price), 0)

/** То, что уходит на сервер: снапшоты названия и цены прайса он проставит сам. */
export const toItemsPayload = (rows: ItemRow[]) =>
  rows
    .filter(r => r.priceItemId && Number(r.qty) > 0)
    .map(r => ({ priceItemId: r.priceItemId, qty: r.qty, price: r.price }))
