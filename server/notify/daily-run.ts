import { useDb } from '../db/client'
import { dailyMessage } from './messages'
import { sendTelegram } from '../utils/telegram'

/**
 * Утренняя сводка: сроки на завтра и просрочка.
 *
 * Тело вынесено из задачи Nitro, потому что запускать его приходится двумя
 * способами. На своём сервере это крон Nitro. На serverless долгоживущего
 * процесса нет вовсе, и расписание живёт на стороне площадки, а сюда
 * приходит обычный HTTP-запрос. Логика при этом одна.
 */
export async function runDailyNotify(): Promise<string> {
  const text = await dailyMessage(await useDb())
  if (!text) return 'сроков и просрочек нет, сообщение не отправлено'
  return await sendTelegram(text)
    ? 'сводка отправлена'
    : 'Telegram не настроен или недоступен'
}
