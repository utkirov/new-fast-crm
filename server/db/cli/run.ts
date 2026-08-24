/** Обёртка для CLI: показывает понятное сообщение вместо стектрейса. */
export async function run(fn: () => Promise<void>) {
  try {
    await fn()
  } catch (e) {
    console.error(`\n${(e as Error).message}\n`)
    process.exit(1)
  }
}
