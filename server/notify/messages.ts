import type { PGlite } from '@electric-sql/pglite'
import { escapeHtml } from '../utils/telegram'
import { money, date } from '../../shared/format'
import { PAYMENT_KINDS, PAYMENT_METHODS, type PaymentKind, type PaymentMethod } from '../../shared/types'

/**
 * Тексты уведомлений.
 *
 * Цифры берутся из order_finance_public — того же представления, что видит
 * менеджер. Расходов, прибыли и маржи в уведомлениях нет и быть не может:
 * чат общий, а цех и менеджеры себестоимость не видят.
 *
 * Функции возвращают null, когда сообщать нечего: пустых сообщений в чат
 * не шлём.
 */

export async function orderCreatedMessage(db: PGlite, orderId: number): Promise<string | null> {
  const { rows } = await db.query<any>(
    `select o.number, o.deadline, c.name as client_name, u.name as manager_name,
            f.total, (select count(*)::int from order_items i where i.order_id = o.id) as items
       from orders o
       join clients c on c.id = o.client_id
       join order_finance_public f on f.id = o.id
       left join users u on u.id = o.manager_id
      where o.id = $1`,
    [orderId],
  )
  const o = rows[0]
  if (!o) return null

  return [
    `🆕 <b>Новый заказ ${escapeHtml(o.number)}</b>`,
    `Клиент: ${escapeHtml(o.client_name)}`,
    `Сумма договора: ${money(o.total)}`,
    `Позиций: ${o.items}`,
    `Срок: ${date(o.deadline)}`,
    o.manager_name ? `Менеджер: ${escapeHtml(o.manager_name)}` : null,
  ].filter(Boolean).join('\n')
}

export async function paymentMessage(db: PGlite, paymentId: number): Promise<string | null> {
  const { rows } = await db.query<any>(
    `select p.amount, p.kind, p.method, o.number, c.name as client_name, f.due
       from payments p
       join orders o on o.id = p.order_id
       join clients c on c.id = o.client_id
       join order_finance_public f on f.id = o.id
      where p.id = $1`,
    [paymentId],
  )
  const p = rows[0]
  if (!p) return null

  const kind = PAYMENT_KINDS[p.kind as PaymentKind].toLowerCase()
  const method = PAYMENT_METHODS[p.method as PaymentMethod].toLowerCase()
  const closed = Number(p.due) <= 0

  return [
    `💰 <b>Оплата по ${escapeHtml(p.number)}</b>`,
    `${escapeHtml(p.client_name)} — ${money(p.amount)} (${kind}, ${method})`,
    closed ? 'Заказ оплачен полностью.' : `Остаток к оплате: ${money(p.due)}`,
  ].join('\n')
}

/**
 * Ежедневная сводка: что сдаём завтра и что уже просрочено. Одним сообщением,
 * а не двумя, — чтобы утро не начиналось с двух почти одинаковых уведомлений.
 * «Завтра» и «просрочено» считаются от app_today(), то есть по Ташкенту.
 */
export async function dailyMessage(db: PGlite): Promise<string | null> {
  const tomorrow = (await db.query<any>(
    `select o.number, c.name as client_name, f.due
       from orders o
       join clients c on c.id = o.client_id
       join order_finance_public f on f.id = o.id
      where o.deadline = app_today() + 1 and o.status < 40
      order by o.number`,
  )).rows

  const late = (await db.query<any>(
    `select o.number, o.deadline, c.name as client_name, st.name as status_name,
            (app_today() - o.deadline) as days
       from orders o
       join clients c on c.id = o.client_id
       join order_statuses st on st.code = o.status
      where o.deadline < app_today() and o.status < 40
      order by o.deadline, o.number`,
  )).rows

  if (!tomorrow.length && !late.length) return null

  const blocks: string[] = []

  if (tomorrow.length) {
    blocks.push([
      `📅 <b>Завтра сдаём — ${tomorrow.length}</b>`,
      ...tomorrow.map(o => {
        const due = Number(o.due) > 0 ? `, остаток ${money(o.due)}` : ', оплачен'
        return `${escapeHtml(o.number)} — ${escapeHtml(o.client_name)}${due}`
      }),
    ].join('\n'))
  }

  if (late.length) {
    blocks.push([
      `🔴 <b>Просрочено — ${late.length}</b>`,
      ...late.map(o =>
        `${escapeHtml(o.number)} — ${escapeHtml(o.client_name)}, срок ${date(o.deadline)}`
        + ` (${o.days} дн.), ${escapeHtml(o.status_name).toLowerCase()}`),
    ].join('\n'))
  }

  return blocks.join('\n\n')
}
