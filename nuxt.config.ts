import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import primeTheme from './app/theme'

export default defineNuxtConfig({
  compatibilityDate: '2026-08-23',
  // Внутренняя система за логином: рендерить страницы на сервере нечего,
  // а SPA снимает возню с пробросом cookie-сессии в серверные запросы.
  ssr: false,
  devtools: { enabled: true },
  // Переходы между страницами открывают десятки раз в день — тот же гейт
  // частоты, что у наведения на строку и переключения раздела в меню:
  // только прозрачность, коротко. Без mode: 'out-in' — он ждёт, пока
  // старая страница полностью уйдёт, и только потом показывает новую,
  // а это лишняя пауза с пустым местом между ними на каждый переход.
  // Одновременный кроссфейд короче и незаметнее. Классы .page-* — в main.css.
  app: { pageTransition: { name: 'page' } },
  modules: ['@vueuse/nuxt', 'nuxt-auth-utils', '@primevue/nuxt-module', '@nuxt/icon', '@nuxtjs/i18n'],
  // Иконки — Phosphor через @iconify-json/ph, установлен локально: сборка
  // не ходит в сеть ни на билде, ни в рантайме, что важно на serverless.
  // mode: 'svg' — компонент рисует настоящий <svg>, а не <span class="iconify">
  // с CSS-маской. Со span'ом не работали бы существующие правила вида
  // `.side-link svg { color: ... }`: переписывать их точечно под класс
  // .iconify дороже, чем одна строка конфига.
  icon: { provider: 'server', mode: 'svg' },

  // Двуязычный интерфейс: русский и узбекский (латиница). strategy: 'no_prefix' —
  // система целиком за логином, отдельные /uz-адреса ей не нужны, переключение
  // языка не должно перестраивать маршруты, как и у переключателя темы рядом.
  // Выбор хранится в cookie — тот же принцип, что useLocalStorage у темы, но
  // инструментом самого модуля, а не вручную.
  i18n: {
    locales: [
      { code: 'ru', name: 'Русский', file: 'ru.json' },
      { code: 'uz', name: 'Oʻzbekcha', file: 'uz.json' },
    ],
    defaultLocale: 'ru',
    langDir: 'locales/',
    strategy: 'no_prefix',
    detectBrowserLanguage: { useCookie: true, cookieKey: 'insaff-locale' },
  },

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
          // Тёмная и светлая палитра заданы через CSS light-dark() прямо
          // в значениях токенов (app/theme.ts) — тот же приём, которым
          // пользуется сама Aura для непеределанных токенов. Переключение
          // идёт через свойство color-scheme, а не через отдельный класс,
          // поэтому свой selector здесь не нужен: false — это «не заводить
          // parallель, переключатель уже есть».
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
