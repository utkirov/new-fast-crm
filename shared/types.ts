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
  note?: string | null
  active: boolean
  accumulated: Money
  /** действующая скидка: manual_discount либо уровень накопления */
  discount: number
  orders_count?: number
}

export interface PriceItem {
  id: number
  name: string
  unit: string
  price: Money
  active: boolean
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
