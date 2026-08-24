import { useDb } from '../../db/client'
import { dailyMessage } from '../../notify/messages'
import { sendTelegram } from '../../utils/telegram'

/**
 * Утренняя сводка по срокам. Расписание задано в nuxt.config, запустить руками
 * можно из Nitro DevTools или через /_nitro/tasks в разработке.
 */
export default defineTask({
  meta: {
    name: 'notify:daily',
    description: 'Сроки на завтра и просрочка — в Telegram',
  },
  async run() {
    const text = await dailyMessage(await useDb())
    if (!text) return { result: 'сроков и просрочек нет, сообщение не отправлено' }
    const sent = await sendTelegram(text)
    return { result: sent ? 'сводка отправлена' : 'Telegram не настроен или недоступен' }
  },
})
