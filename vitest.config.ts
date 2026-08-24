import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    // PGlite — одно соединение на процесс, параллельные файлы дрались бы за него
    fileParallelism: false,
    testTimeout: 30_000,
  },
})
