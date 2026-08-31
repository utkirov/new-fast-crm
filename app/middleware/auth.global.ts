import { NAV, type SessionUser } from '~~/shared/types'

/**
 * Без сессии пускаем только на вход. Это удобство навигации,
 * а не защита данных: доступ решают серверные роуты.
 *
 * Сессий две и они не пересекаются. У сотрудника в сессии `user`, у клиента —
 * `client`, и ключи разные не для красоты: `requireUserSession` требует
 * именно `user`, поэтому сессия клиента отваливается на каждом служебном
 * роуте сама. Здесь мы только не показываем чужие страницы вместо ответа 401.
 */
export default defineNuxtRouteMiddleware((to) => {
  const { loggedIn, user, session } = useUserSession()
  const client = computed(() => (session.value as { client?: { id: number } } | null)?.client)

  const inPortal = to.path === '/portal' || to.path.startsWith('/portal/')

  if (inPortal) {
    if (client.value) {
      return to.path === '/portal/login' ? navigateTo('/portal') : undefined
    }
    // Сотрудник в кабинете клиента делать нечего: его данные в системе.
    if (loggedIn.value) return navigateTo('/orders')
    return to.path === '/portal/login' ? undefined : navigateTo('/portal/login')
  }

  // Клиент за пределами кабинета — всегда обратно в кабинет, включая /login.
  if (client.value) return navigateTo('/portal')

  if (to.path === '/login') {
    return loggedIn.value ? navigateTo('/orders') : undefined
  }
  if (!loggedIn.value) {
    return navigateTo('/login')
  }

  /**
   * Раздел не для этой роли — говорим об этом, а не показываем пустую
   * страницу. Менеджер, набравший /summary руками, раньше получал каркас
   * отчёта без единой цифры: сервер честно отвечал 403, а интерфейс молчал.
   *
   * Список ролей берётся из того же NAV, что рисует меню, — второго
   * перечня прав на клиенте заводить незачем. Защита по-прежнему на сервере.
   */
  const section = NAV.find(i => to.path === i.path || to.path.startsWith(`${i.path}/`))
  const role = (user.value as SessionUser | null)?.role
  if (section && role && !(section.roles as readonly string[]).includes(role)) {
    // Без имени раздела: useI18n() здесь недоступен — глобальный миддлвар
    // отрабатывает раньше, чем встаёт плагин i18n, и валит инициализацию
    // приложения на каждой странице, а не только на этой редкой ошибке.
    throw createError({
      statusCode: 403,
      message: 'Этот раздел доступен другим ролям.',
      fatal: true,
    })
  }
})
