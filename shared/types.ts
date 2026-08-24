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
