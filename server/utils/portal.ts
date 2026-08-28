import type { H3Event } from 'h3'

/**
 * Сессия кабинета клиента.
 *
 * Ключ в сессии другой — `client`, а не `user`. Это не мелочь оформления:
 * `requireUserSession` из nuxt-auth-utils требует именно `user`, поэтому
 * сессия клиента отваливается на каждом служебном роуте сама, без единой
 * дополнительной проверки. Ошибиться и забыть закрыть роут физически негде.
 *
 * Обратное тоже верно: сотрудник с обычной сессией в кабинет не попадёт —
 * `client` в ней не выставлен.
 */
export interface ClientSession {
  id: number
  name: string
}

export async function requireClient(event: H3Event): Promise<ClientSession> {
  const session = await getUserSession(event) as { client?: ClientSession }
  const client = session?.client
  if (!client?.id) {
    throw createError({ statusCode: 401, message: 'Войдите в кабинет по телефону и паролю' })
  }
  return client
}
