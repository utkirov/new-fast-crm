import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'

export default defineNuxtConfig({
  compatibilityDate: '2026-08-23',
  // Внутренняя система за логином: рендерить страницы на сервере нечего,
  // а SPA снимает возню с пробросом cookie-сессии в серверные запросы.
  ssr: false,
  devtools: { enabled: true },
  modules: ['@pinia/nuxt', 'nuxt-auth-utils'],
  css: ['~/assets/css/main.css'],
  vite: {
    plugins: [tailwindcss()],
  },
  nitro: {
    // PGlite тянет .wasm и .data рядом с собой — бандлить его нельзя
    externals: { external: ['@electric-sql/pglite', 'pdfmake', 'exceljs'] },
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
  },
  typescript: { strict: true },
})
