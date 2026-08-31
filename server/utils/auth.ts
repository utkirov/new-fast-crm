import { createError } from 'h3'
import type { H3Event } from 'h3'
import type { Role, SessionUser } from '../../shared/types'
import type { Queryable } from '../db/types'

/**
 * Единственное место, где решается «можно или нельзя».
 * Скрытие кнопок в интерфейсе — удобство, а не защита: каждый роут
 * начинается с requireUser или requireRole.
 */
export async function requireUser(event: H3Event): Promise<SessionUser> {
  const { user } = await requireUserSession(event)
  return user as SessionUser
}

export async function requireRole(event: H3Event, ...roles: Role[]): Promise<SessionUser> {
  const user = await requireUser(event)
  if (!roles.includes(user.role)) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Forbidden',
      message: 'У вашей роли нет доступа к этому разделу',
    })
  }
  return user
}

/**
 * Менеджер видит и трогает только свои заказы — те, где он стоит менеджером.
 * Директору и финансисту ограничение не ставится: у финансиста в принципе
 * нет своих заказов, а директору по работе нужны все.
 *
 * 404, а не 403: чужой номер заказа для менеджера должен выглядеть так же,
 * как несуществующий, — «доступен только свой» подтвердил бы, что заказ
 * вообще есть, просто не его.
 */
export async function requireOwnOrder(db: Queryable, user: SessionUser, orderId: number) {
  if (user.role !== 'manager') return
  const { rows } = await db.query<{ manager_id: number | null }>(
    'select manager_id from orders where id = $1', [orderId],
  )
  if (!rows[0] || rows[0].manager_id !== user.id) {
    throw createError({ statusCode: 404, message: 'Заказ не найден' })
  }
}

/**
 * Название роли для журнала событий. Только для audit_log: запись — снимок
 * на момент события, как и user_name там же, и не должна задним числом
 * менять язык вместе с переключателем интерфейса. Подписи для интерфейса —
 * в i18n (`role.<значение>`), это разные вещи с разным временем жизни.
 */
export const ROLE_NAMES_RU: Record<Role, string> = {
  director: 'Директор',
  finance: 'Финансист',
  manager: 'Менеджер',
}

/** Видит ли роль расходы, прибыль и маржу. */
export const canSeeFinance = (role: Role) => role === 'director' || role === 'finance'

/** Какое представление финансов отдавать: у менеджера физически нет spent/profit. */
export const financeView = (role: Role) =>
  canSeeFinance(role) ? 'order_finance' : 'order_finance_public'
