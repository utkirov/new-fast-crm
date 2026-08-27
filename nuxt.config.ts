import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'

export default defineNuxtConfig({
  compatibilityDate: '2026-08-23',
  // Внутренняя система за логином: рендерить страницы на сервере нечего,
  // а SPA снимает возню с пробросом cookie-сессии в серверные запросы.
  ssr: false,
  devtools: { enabled: true },
  modules: ['@vueuse/nuxt', 'nuxt-auth-utils'],
  css: ['~/assets/css/main.css'],
  vite: {
    plugins: [tailwindcss()],
  },
  nitro: {
    // PGlite тянет .wasm и .data рядом с собой — бандлить его нельзя
    externals: { external: ['@electric-sql/pglite', 'pdfmake', 'exceljs'] },
    experimental: { tasks: true },
    routeRules: {
      // Минимум, который имеет смысл для системы в локальной сети.
      // CSP и защита от ботов здесь охраняли бы от того, чего в ней нет.
      '/**': {
        headers: {
          'x-content-type-options': 'nosniff',
          'x-frame-options': 'DENY',
          'referrer-policy': 'no-referrer',
        },
      },
      // Чек и выгрузки не должны оседать в кэше браузера: в них суммы,
      // клиенты и остатки. Общий компьютер в офисе — обычное дело.
      '/api/**': { headers: { 'cache-control': 'no-store' } },
    },
    // Крон считается по времени сервера, а сервер в UTC: 04:00 UTC — это 09:00
    // в Ташкенте. При переносе на сервер с местным временем поправить здесь.
    scheduledTasks: { '0 4 * * *': ['notify:daily'] },
    // .sql попадают в сборку и одинаково читаются в dev и в .output
    // Путь абсолютный: относительный резолвится от srcDir (app/), а не от корня
    serverAssets: [
      {
        baseName: 'migrations',
        dir: fileURLToPath(new URL('./server/db/migrations', import.meta.url)),
      },
      // Шрифты чека встраиваются в PDF, поэтому .woff обязан попасть в .output
      {
        baseName: 'pdffonts',
        dir: fileURLToPath(new URL('./server/pdf/fonts', import.meta.url)),
      },
    ],
  },
  runtimeConfig: {
    session: {
      // NUXT_SESSION_PASSWORD в .env, не короче 32 символов
      password: '',
    },
    // NUXT_TELEGRAM_BOT_TOKEN и NUXT_TELEGRAM_CHAT_ID в .env.
    // Пусто — уведомления просто не отправляются, приложение работает как раньше.
    telegram: {
      botToken: '',
      chatId: '',
    },
  },
  typescript: { strict: true },
})
