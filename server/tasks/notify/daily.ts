import { runDailyNotify } from '../../notify/daily-run'

/**
 * Утренняя сводка по срокам. Расписание задано в nuxt.config и работает
 * там, где есть долгоживущий процесс. На serverless его нет — там ту же
 * работу запускает POST /api/tasks/daily по расписанию площадки.
 */
export default defineTask({
  meta: {
    name: 'notify:daily',
    description: 'Сроки на завтра и просрочка — в Telegram',
  },
  async run() {
    return { result: await runDailyNotify() }
  },
})
