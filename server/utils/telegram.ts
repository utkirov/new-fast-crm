const API = 'https://api.telegram.org'

/** parse_mode HTML: имена клиентов приходят из базы и могут содержать < & >. */
export const escapeHtml = (s: string) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/**
 * Отправка сообщения в общий чат.
 *
 * Не настроено — молча ничего не делаем и возвращаем false: разработка, тесты
 * и первый запуск у заказчика не должны зависеть от внешнего сервиса.
 * Ошибка отправки тоже не роняет вызывающий код: уведомление — не транзакция.
 */
export async function sendTelegram(text: string): Promise<boolean> {
  const { botToken, chatId } = useRuntimeConfig().telegram
  if (!botToken || !chatId) return false

  try {
    const res = await $fetch<{ ok: boolean }>(`${API}/bot${botToken}/sendMessage`, {
      method: 'POST',
      body: { chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true },
      timeout: 10_000,
    })
    return res.ok === true
  } catch (e) {
    // Токен лежит в URL запроса и попал бы в лог вместе с текстом ошибки.
    const safe = String((e as Error).message ?? e).replaceAll(botToken, '***')
    console.error('[telegram] не отправлено:', safe)
    return false
  }
}

/**
 * Отправка в фоне: пользователь не должен ждать Telegram в HTTP-ответе.
 * ponytail: плавающий промис, а не очередь. Процесс Nitro долгоживущий, потеря
 * уведомления при падении процесса приемлема — деньги и заказы уже в базе.
 * Если уведомления станут обязательными, здесь появится таблица исходящих.
 */
export function sendInBackground(text: string) {
  void sendTelegram(text)
}
