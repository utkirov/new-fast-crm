import type { Db } from '../db/types'
import type { SessionUser } from '../../shared/types'

export type AuditAction = 'create' | 'update' | 'delete'

/**
 * Запись в журнал. Вызывается из роутов после успешной операции: если запись
 * не удалась, действие уже произошло — валить ответ из-за журнала неправильно,
 * поэтому ошибка только логируется.
 *
 * orderId — прямая ссылка на заказ, если событие с ним связано (сам заказ,
 * его оплата, расход, правка состава). Так лента «что происходило с этим
 * заказом» строится одним запросом по order_id, а не JOIN'ом к payments
 * или expenses по их собственному id — тот JOIN потерял бы запись, если
 * платёж или расход потом удалили.
 */
export async function audit(
  db: Db,
  user: SessionUser,
  action: AuditAction,
  entity: string,
  entityId: number | null,
  summary: string,
  orderId: number | null = null,
) {
  try {
    await db.query(
      `insert into audit_log (user_id, user_name, action, entity, entity_id, summary, order_id)
       values ($1,$2,$3,$4,$5,$6,$7)`,
      [user.id, user.name, action, entity, entityId, summary, orderId],
    )
  } catch (e) {
    console.error('[audit] не удалось записать в журнал:', (e as Error).message)
  }
}
