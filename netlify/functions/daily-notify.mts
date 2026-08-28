import type { Config } from '@netlify/functions'

/**
 * Утренняя сводка в Telegram по расписанию Netlify.
 *
 * Своей логики здесь нет — только звонок в приложение: вся работа с базой
 * и текстами живёт в server/notify, и раздваивать её ради расписания было
 * бы прямым путём к тому, что однажды они разойдутся.
 *
 * Крон Netlify считает по UTC, а «утро» у нас ташкентское: 04:00 UTC — это
 * 09:00 в Ташкенте. Пояс сервера тут ни при чём, поэтому строка не поедет
 * при переезде между регионами.
 */
export default async () => {
  const base = process.env.URL ?? process.env.DEPLOY_URL
  const secret = process.env.NUXT_TASK_SECRET
  if (!base || !secret) {
    console.error('[daily] нет URL или NUXT_TASK_SECRET — сводка пропущена')
    return new Response('not configured', { status: 500 })
  }

  const r = await fetch(`${base}/api/tasks/daily`, {
    method: 'POST',
    headers: { 'x-task-secret': secret },
  })
  const body = await r.text()
  console.log(`[daily] ${r.status} ${body}`)
  return new Response(body, { status: r.ok ? 200 : 500 })
}

export const config: Config = {
  schedule: '0 4 * * *',
}
