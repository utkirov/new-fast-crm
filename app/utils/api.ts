/** Текст ошибки от Nitro: createError({ message }) кладёт его в data.message. */
export const apiError = (e: unknown) =>
  (e as any)?.data?.message ?? (e as any)?.message ?? 'Не удалось выполнить действие'
