export type Role = 'director' | 'finance' | 'manager'

export interface SessionUser {
  id: number
  login: string
  name: string
  role: Role
}

/** Для перебора (варианты роли в форме и т. п.) — подписи теперь в i18n, role.<значение>. */
export const ROLES: readonly Role[] = ['director', 'finance', 'manager']

/**
 * Какие разделы видит роль. Меню строится отсюда, права проверяет сервер.
 * Подписи — в i18n (`nav.<путь без слэша>`), здесь только состав и права:
 * второго перечня текста не заводим, ключ считается из path.
 */
export const NAV = [
  { path: '/orders',   roles: ['director', 'finance', 'manager'] },
  { path: '/clients',  roles: ['director', 'finance', 'manager'] },
  { path: '/price',    roles: ['director', 'finance', 'manager'] },
  { path: '/summary',  roles: ['director', 'finance'] },
  { path: '/settings', roles: ['director'] },
] as const satisfies ReadonlyArray<{ path: string, roles: readonly Role[] }>

export const navFor = (role: Role) => NAV.filter(i => (i.roles as readonly Role[]).includes(role))

export type ClientType = 'legal' | 'person'
export type Lang = 'ru' | 'uz'

/** Для перебора — подписи в i18n, clientType.<значение> и lang.<значение>. */
export const CLIENT_TYPES: readonly ClientType[] = ['legal', 'person']
export const LANGS: readonly Lang[] = ['ru', 'uz']

/** numeric приходит из Postgres строкой. Не приводим на границе — форматируем при выводе. */
export type Money = string | number

export interface Client {
  id: number
  name: string
  type: ClientType
  phone: string | null
  inn?: string | null
  bank_details?: string | null
  lang: Lang
  start_amount: Money
  manual_discount: number | null
  telegram?: string | null
  referred_by?: string | null
  birthday?: string | null
  /** ответственное лицо и его роль — заполняются у юрлица */
  contact_name?: string | null
  contact_role?: string | null
  note?: string | null
  active: boolean
  accumulated: Money
  /** действующая скидка: manual_discount либо уровень накопления */
  discount: number
  /** бонусный счёт: 1% с каждой оплаты, тратится на любом будущем заказе */
  bonus_earned?: Money
  bonus_spent?: Money
  bonus_balance?: Money
  orders_count?: number
  /** дебиторка: сумма остатков по всем заказам клиента */
  debt?: Money
}

export interface PriceCategory {
  id: number
  name: string
  sort: number
}

export interface PriceGroup {
  id: number
  name: string
  sort: number
  /** null — группа вне категорий, показывается отдельно. */
  category_id: number | null
  category_name?: string | null
}

/** «от такого количества — такая цена за единицу» */
export interface PriceTier {
  min_qty: Money
  price: Money
  /** Ключ строки для DataTable: у тиража нет собственного id в форме. */
  __k?: number
  /** закупочная цена подрядчика; null — печатаем сами. Менеджеру не приходит */
  cost?: Money | null
}

export interface PriceItem {
  id: number
  name: string
  unit: string
  price: Money
  /** закупочная цена подрядчика; null — печатаем сами. Менеджеру не приходит */
  cost?: Money | null
  active: boolean
  group_id: number | null
  group_name?: string | null
  category_id?: number | null
  category_name?: string | null
  /** превью на карточке — data URL; null — фото нет */
  image?: string | null
  /** доступные цвета позиции, свободный список */
  colors?: string[]
  /** true — печатает подрядчик, расход идёт в POST /api/orders/:id/outsource.
      Независимо от cost: у своих позиций тоже может быть себестоимость. */
  is_outsource: boolean
  /** пусто — в заказ идёт розничная price */
  tiers?: PriceTier[]
}

export interface OrderItem {
  id: number
  sort: number
  /** позиция прайса, из которой сделан снапшот; null — услугу удалили из прайса */
  price_item_id: number | null
  name_snapshot: string
  unit: string
  qty: Money
  list_price: Money
  price: Money
  sum: Money
  price_changed: boolean
  /** Чек-лист: позиция сделана и заметка цеха по ней. */
  done: boolean
  note?: string | null
}

export interface OrderStatus {
  code: number
  name: string
  milestone: number
  is_final: boolean
}

export interface Order {
  id: number
  number: string
  created_at: string
  deadline: string
  status: number
  status_name: string
  milestone: number
  is_final?: boolean
  /** Отменён ли заказ — независимо от status: отмена возможна с любого шага. */
  cancelled_at?: string | null
  overdue: boolean
  /** Готовность по чек-листу состава: сколько позиций из скольких. */
  items_total?: number
  items_done?: number
  /** Доля готовых позиций, 0…1. null — позиций нет, заказ ещё черновик. */
  progress?: string | number | null
  discount_percent: number
  comment: string | null
  client_id: number
  client_name: string
  client_phone?: string | null
  client_lang?: Lang
  /** Контакты клиента для окна «Клиент» в карточке заказа. */
  client_type?: ClientType
  client_telegram?: string | null
  client_contact_name?: string | null
  client_contact_role?: string | null
  manager_name?: string | null
  /** остаток на бонусном счёте клиента — до списания по этому заказу */
  client_bonus_balance: Money
  subtotal: Money
  total: Money
  /** уже за вычетом возвратов по этому заказу */
  paid: Money
  /** возвращено клиенту по этому заказу */
  refunded: Money
  /** списано с бонусного счёта клиента в счёт этого заказа */
  bonus_redeemed: Money
  due: Money
  /** только для директора и финансиста: менеджеру эти колонки не приходят вовсе */
  spent?: Money
  profit?: Money
  margin?: Money | null
  items?: OrderItem[]
}

export type PaymentKind = 'prepay' | 'postpay'
export type PaymentMethod = 'cash' | 'transfer' | 'card'

/**
 * Тип оплаты выводится, а не выбирается: первая оплата по заказу — аванс,
 * все следующие — просто оплата. Правило заказчика; руками его не ставят,
 * иначе три менеджера заполнят поле тремя способами.
 *
 * Для перебора — подписи в i18n, paymentKind.<значение> и paymentMethod.<значение>.
 */
export const PAYMENT_KINDS: readonly PaymentKind[] = ['prepay', 'postpay']
export const PAYMENT_METHODS: readonly PaymentMethod[] = ['cash', 'transfer', 'card']

export interface Payment {
  id: number
  date: string
  amount: Money
  kind: PaymentKind
  method: PaymentMethod
  note?: string | null
}

export interface Expense {
  id: number
  date: string
  category: string
  category_name: string
  amount: Money
  note: string | null
}

export interface ExpenseCategory {
  code: string
  name: string
}

/** Ответ GET /api/orders/:id/finance — роут закрыт от менеджера ролью. */
export interface OrderFinance {
  subtotal: Money
  total: Money
  paid: Money
  refunded: Money
  bonus_redeemed: Money
  due: Money
  spent: Money
  profit: Money
  margin: Money | null
  payments: Payment[]
  expenses: Expense[]
  bonus_redemptions: { id: number, date: string, amount: Money }[]
  refunds: { id: number, date: string, amount: Money, note: string | null }[]
}

export interface SummaryReport {
  from: string
  to: string
  /** заказы за период — по дате создания */
  orders_count: number
  subtotal: Money
  revenue: Money
  spent: Money
  profit: Money
  margin: number | null
  /** движение денег за период — по датам оплат и расходов */
  paid_in: Money
  spent_out: Money
  /** состояние на сегодня, от периода не зависит */
  debt: Money
  overdue_count: number
  avg_order: Money | null
  expenses_by_category: { code: string, name: string, amount: Money }[]
  /** по дням периода, включая дни без единого заказа */
  trend: { day: string, revenue: Money, orders_count: number }[]
  top_services: { name: string, revenue: Money, qty: number, orders_count: number }[]
  by_category: { name: string, revenue: Money }[]
  by_status: { code: number, name: string, orders_count: number }[]
}

export interface ClientReportRow {
  id: number
  name: string
  orders_count: number
  revenue: Money
  paid: Money
  debt: Money
  accumulated: Money
  discount: number
}

export interface ManagerReportRow {
  id: number
  name: string
  orders_count: number
  revenue: Money
  spent: Money
  profit: Money
  debt: Money
  overdue_count: number
}

export interface DeviationRow {
  id: number
  order_id: number
  number: string
  created_at: string
  client_name: string
  name_snapshot: string
  unit: string
  qty: Money
  list_price: Money
  price: Money
  diff_per_unit: Money
  diff_total: Money
  diff_share: number | null
}

export interface ReferralRow {
  source: string | null
  clients_count: number
  accumulated: Money
}

export interface DiscountTier {
  id: number
  min_amount: Money
  percent: number
}

export interface ManagedUser {
  id: number
  login: string
  name: string
  role: Role
  active: boolean
  created_at: string
}

export interface AuditEntry {
  id: number
  at: string
  user_name: string
  action: 'create' | 'update' | 'delete'
  entity: string
  entity_id: number | null
  summary: string
}
