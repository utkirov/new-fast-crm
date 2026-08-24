import type { PGlite } from '@electric-sql/pglite'
import type { SessionUser } from '../../shared/types'

export type AuditAction = 'create' | 'update' | 'delete'

/**
 * Запись в журнал. Вызывается из роутов после успешной операции: если запись
 * не удалась, действие уже произошло — валить ответ из-за журнала неправильно,
 * поэтому ошибка только логируется.
 */
export async function audit(
  db: PGlite,
  user: SessionUser,
  action: AuditAction,
  entity: string,
  entityId: number | null,
  summary: string,
) {
  try {
    await db.query(
      `insert into audit_log (user_id, user_name, action, entity, entity_id, summary)
       values ($1,$2,$3,$4,$5,$6)`,
      [user.id, user.name, action, entity, entityId, summary],
    )
  } catch (e) {
    console.error('[audit] не удалось записать в журнал:', (e as Error).message)
  }
}
