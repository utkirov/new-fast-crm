import { closeDb } from '../db/client'

/**
 * Nitro при остановке зовёт хук close — закрываем базу здесь, а не только
 * по сигналу процесса: в dev перезапуск идёт через хук, сигнала не будет.
 * Незакрытая PGlite стартует как после падения и сжигает 32 номера заказа.
 */
export default defineNitroPlugin((nitro) => {
  nitro.hooks.hook('close', async () => {
    await closeDb()
  })
})
