import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'

export default defineNuxtConfig({
  compatibilityDate: '2026-08-23',
  devtools: { enabled: true },
  modules: ['@pinia/nuxt', 'nuxt-auth-utils'],
  css: ['~/assets/css/main.css'],
  vite: {
    plugins: [tailwindcss()],
  },
  nitro: {
    // PGlite тянет .wasm и .data рядом с собой — бандлить его нельзя
    externals: { external: ['@electric-sql/pglite'] },
    // .sql попадают в сборку и одинаково читаются в dev и в .output
    // Путь абсолютный: относительный резолвится от srcDir (app/), а не от корня
    serverAssets: [{
      baseName: 'migrations',
      dir: fileURLToPath(new URL('./server/db/migrations', import.meta.url)),
    }],
  },
  runtimeConfig: {
    session: {
      // NUXT_SESSION_PASSWORD в .env, не короче 32 символов
      password: '',
    },
  },
  typescript: { strict: true },
})
