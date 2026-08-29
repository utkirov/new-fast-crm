import { requireRole } from '../../utils/auth'
import { useDb } from '../../db/client'
import { idOrNull, id as parseId } from '../../utils/validate'
import { audit } from '../../utils/audit'

/**
 * Перекладывает группу в другую категорию. Отдельный роут, а не поле в
 * общей форме группы, — группу заводят редко, а вот при первом разборе
 * каталога по категориям её захотят переносить не по одному разу.
 */
export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'director')
  const groupId = parseId(getRouterParam(event, 'id'), 'Группа прайса')
  const categoryId = idOrNull((await readBody(event))?.category_id, 'Категория')

  const db = await useDb()
  const { rows } = await db.query<{ name: string }>(
    'update price_groups set category_id = $2 where id = $1 returning name',
    [groupId, categoryId],
  )
  if (!rows[0]) throw createError({ statusCode: 404, message: 'Группа не найдена' })

  await audit(db, user, 'update', 'price_group', groupId, `Группа «${rows[0].name}» перенесена в другую категорию`)
  return { ok: true }
})
