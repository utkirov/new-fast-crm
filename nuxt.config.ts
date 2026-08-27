import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import primeTheme from './app/theme'

export default defineNuxtConfig({
  compatibilityDate: '2026-08-23',
  // Внутренняя система за логином: рендерить страницы на сервере нечего,
  // а SPA снимает возню с пробросом cookie-сессии в серверные запросы.
  ssr: false,
  devtools: { enabled: true },
  modules: ['@vueuse/nuxt', 'nuxt-auth-utils', '@primevue/nuxt-module'],

  primevue: {
    autoImport: true,
    options: {
      // Ключ PrimeUI из .env. Проверка идёт на клиенте, поэтому ключ всё равно
      // попадает в сборку — переменная бережёт его от git, а не от пользователя.
      //
      // В типах модуля 5.0.1 опции license нет, хотя плагин её читает
      // (primevue/umd: `n.license && ar({primeui: n.license})`). Проверено:
      // без неё в углу висит плашка Invalid PrimeUI License, с ней — нет.
      ...{ license: process.env.NUXT_PRIMEVUE_LICENSE },
      // Ripple выключен: настольная система, эффект тут только шумит.
      ripple: false,
      theme: {
        preset: primeTheme,
        options: {
          // Тёмной темы у приложения нет — иначе PrimeVue включал бы её
          // по системной настройке, а остальной интерфейс остался бы светлым.
          darkModeSelector: false,
          // Слой между base и components: утилиты Tailwind должны
          // перебивать кит, а не наоборот.
          cssLayer: { name: 'primevue', order: 'theme, base, primevue, components, utilities' },
        },
      },
    },
  },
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
