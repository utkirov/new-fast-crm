import { describe, it, expect } from 'vitest'
import { rowSum, itemsSubtotal, type ItemRow } from '../app/utils/order'

/**
 * rowSum/itemsSubtotal получают price и qty строками прямо из полей формы,
 * то есть уже с маской: «50 000» с неразрывным пробелом-разрядом. Голый
 * Number() на такой строке даёт NaN, а `|| 0` тихо превращал сумму строки
 * в ноль — регрессия, пойманная на живой странице, где показанная сумма
 * состава разъехалась с показанным итогом.
 */

// Ровно то, что кладёт maskMoney через Intl.NumberFormat('ru-RU') — разряд
// неразрывным пробелом, не обычным. Именно этот байт приходит из формы.
const nbsp = (n: number) => new Intl.NumberFormat('ru-RU').format(n)

describe('Сумма строки заказа: маска денег не должна давать ноль', () => {
  it('цена с разрядом (неразрывный пробел, как из maskMoney) считается как есть', () => {
    expect(rowSum('1', nbsp(50000))).toBe(50000)
    expect(rowSum('2', nbsp(12500))).toBe(25000)
  })

  it('цена без разряда — тоже верно, это не должно было ломаться', () => {
    expect(rowSum('3', '500')).toBe(1500)
  })

  it('дробное количество (м²) с ценой в разрядах', () => {
    expect(rowSum('12.5', nbsp(1000))).toBe(12500)
  })

  it('itemsSubtotal складывает несколько строк с разрядами', () => {
    const rows: ItemRow[] = [
      { priceItemId: 1, qty: '1', price: nbsp(50000) },
      { priceItemId: 2, qty: '2', price: nbsp(12500) },
    ]
    expect(itemsSubtotal(rows)).toBe(75000)
  })
})
