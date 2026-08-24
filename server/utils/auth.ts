import type { H3Event } from 'h3'
import type { Role, SessionUser } from '../../shared/types'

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

/** Видит ли роль расходы, прибыль и маржу. */
export const canSeeFinance = (role: Role) => role === 'director' || role === 'finance'

/** Какое представление финансов отдавать: у менеджера физически нет spent/profit. */
export const financeView = (role: Role) =>
  canSeeFinance(role) ? 'order_finance' : 'order_finance_public'
