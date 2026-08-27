export type Role = 'director' | 'finance' | 'manager'

export interface SessionUser {
  id: number
  login: string
  name: string
  role: Role
}

export const ROLE_NAMES: Record<Role, string> = {
  director: 'Директор',
  finance: 'Финансист',
  manager: 'Менеджер',
}

/** Какие разделы видит роль. Меню строится отсюда, права проверяет сервер. */
export const NAV = [
  { path: '/orders',   label: 'Заказы',   roles: ['director', 'finance', 'manager'] },
  { path: '/clients',  label: 'Клиенты',  roles: ['director', 'finance', 'manager'] },
  { path: '/price',    label: 'Прайс',    roles: ['director', 'finance', 'manager'] },
  { path: '/summary',  label: 'Сводка',   roles: ['director', 'finance'] },
  { path: '/settings', label: 'Настройки', roles: ['director'] },
] as const satisfies ReadonlyArray<{ path: string, label: string, roles: readonly Role[] }>

export const navFor = (role: Role) => NAV.filter(i => (i.roles as readonly Role[]).includes(role))

export type ClientType = 'legal' | 'person'
export type Lang = 'ru' | 'uz'

export const CLIENT_TYPES: Record<ClientType, string> = {
  legal: 'Юрлицо',
  person: 'Физлицо',
}

export const LANGS: Record<Lang, string> = {
  ru: 'Русский',
  uz: 'Oʻzbekcha',
}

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
  orders_count?: number
  /** дебиторка: сумма остатков по всем заказам клиента */
  debt?: Money
}

export interface PriceGroup {
  id: number
  name: string
  sort: number
}

/** «от такого количества — такая цена за единицу» */
export interface PriceTier {
  min_qty: Money
  price: Money
}

export interface PriceItem {
  id: number
  name: string
  unit: string
  price: Money
  active: boolean
  group_id: number | null
  group_name?: string | null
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
  overdue: boolean
  discount_percent: number
  comment: string | null
  client_id: number
  client_name: string
  client_phone?: string | null
  client_lang?: Lang
  manager_name?: string | null
  subtotal: Money
  total: Money
  paid: Money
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
 * Разделение prepay/postpay менеджер ставит руками — автоматического правила
 * заказчик пока не дал. Подписи объясняют, что имеется в виду.
 */
export const PAYMENT_KINDS: Record<PaymentKind, string> = {
  prepay: 'Предоплата',
  postpay: 'Постоплата',
}

export const PAYMENT_METHODS: Record<PaymentMethod, string> = {
  cash: 'Наличные',
  transfer: 'Перечисление',
  card: 'Карта',
}

export interface Payment {
  id: number
  date: string
  amount: Money
  kind: PaymentKind
  method: PaymentMethod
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
  due: Money
  spent: Money
  profit: Money
  margin: Money | null
  payments: Payment[]
  expenses: Expense[]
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
  expenses_by_category: { code: string, name: string, amount: Money }[]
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
