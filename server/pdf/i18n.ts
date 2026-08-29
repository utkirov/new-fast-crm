export type Lang = 'ru' | 'uz'

/**
 * Двуязычен только чек — интерфейс остаётся русским, i18n-библиотека не нужна.
 *
 * Узбекская латиница пишется через U+02BB (ʻ), не через апостроф. Шрифты часто
 * не содержат этот символ, и «toʻlovi» печатается квадратом; покрытие глифов
 * проверяет автотест.
 */
export interface ReceiptStrings {
  receipt: string
  date: string
  client: string
  phone: string
  deadline: string
  row: string
  name: string
  unit: string
  qty: string
  price: string
  sum: string
  subtotal: string
  discount: string
  total: string
  paid: string
  bonusRedeemed: string
  due: string
  currency: string
  thanks: string
}

export const T: Record<Lang, ReceiptStrings> = {
  ru: {
    receipt: 'Счёт-заказ',
    date: 'Дата',
    client: 'Клиент',
    phone: 'Телефон',
    deadline: 'Срок готовности',
    row: '№',
    name: 'Наименование',
    unit: 'Ед.',
    qty: 'Кол-во',
    price: 'Цена',
    sum: 'Сумма',
    subtotal: 'Сумма позиций',
    discount: 'Скидка',
    total: 'К оплате',
    paid: 'Внесено',
    bonusRedeemed: 'Списано бонусом',
    due: 'Остаток к оплате',
    currency: 'сум',
    thanks: 'Спасибо за заказ.',
  },
  uz: {
    receipt: 'Hisob-buyurtma',
    date: 'Sana',
    client: 'Mijoz',
    phone: 'Telefon',
    deadline: 'Tayyor boʻlish muddati',
    row: '№',
    name: 'Nomi',
    unit: 'Oʻlchov',
    qty: 'Soni',
    price: 'Narxi',
    sum: 'Summa',
    subtotal: 'Pozitsiyalar boʻyicha jami',
    discount: 'Chegirma',
    total: 'Toʻlovga',
    paid: 'Toʻlangan',
    bonusRedeemed: 'Bonusdan yechildi',
    due: 'Toʻlanmagan qoldiq',
    currency: 'soʻm',
    thanks: 'Buyurtmangiz uchun rahmat.',
  },
}
