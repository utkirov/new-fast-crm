import { closeDb } from '../db/client'

/**
 * Nitro при остановке зовёт хук close — закрываем базу здесь, а не только
 * по сигналу процесса: в dev перезапуск идёт через хук, сигнала не будет.
 *
 * Встроенной базе это критично: незакрытая, она стартует как после падения
 * и сжигает 32 номера заказа. Пулу Postgres — просто вежливость.
 */
export default defineNitroPlugin((nitro) => {
  nitro.hooks.hook('close', async () => {
    await closeDb()
  })
})
