/**
 * Без сессии пускаем только на вход. Это удобство навигации,
 * а не защита данных: доступ решают серверные роуты.
 */
export default defineNuxtRouteMiddleware((to) => {
  const { loggedIn } = useUserSession()
  if (to.path === '/login') {
    return loggedIn.value ? navigateTo('/orders') : undefined
  }
  if (!loggedIn.value) {
    return navigateTo('/login')
  }
})
