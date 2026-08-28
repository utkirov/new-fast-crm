import { runDailyNotify } from '../../notify/daily-run'

/**
 * Утренняя сводка по расписанию площадки.
 *
 * Роут закрыт общим секретом, а не сессией: зовёт его не человек, а крон.
 * Секрет сравнивается целиком, без ранних выходов по длине — на публичном
 * адресе это единственный замок, и подбирать его никто не должен.
 *
 * Секрет не задан — роут отвечает 404, как будто его нет. Так на установке
 * без крона он не висит открытой дверью.
 */
export default defineEventHandler(async (event) => {
  const secret = process.env.NUXT_TASK_SECRET ?? ''
  if (!secret) throw createError({ statusCode: 404, message: 'Not Found' })

  const given = getHeader(event, 'x-task-secret') ?? ''
  if (given.length !== secret.length || given !== secret) {
    throw createError({ statusCode: 401, message: 'Unauthorized' })
  }

  return { result: await runDailyNotify() }
})
