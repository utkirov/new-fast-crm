import { requireUser, canSeeFinance, financeView } from '../../utils/auth'
import { useDb } from '../../db/client'

/**
 * Список заказов. Финансовые колонки приходят из представления, выбранного
 * по роли: менеджеру физически нечего отфильтровывать — spent и profit
 * в его представлении отсутствуют.
 */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const db = await useDb()
  const query = getQuery(event)

  const q = String(query.q ?? '').trim()
  const status = Number(query.status ?? 0) || 0
  const clientId = Number(query.clientId ?? 0) || 0
  const overdue = String(query.overdue ?? '') === '1'
  // Отменённые не показываются по умолчанию — та же логика, что у выданных
  // на доске: не мешать под ногами, но не терять из виду. showCancelled=1
  // достаёт их обратно для поиска и разбора.
  const showCancelled = String(query.showCancelled ?? '') === '1'
  // mine=1 вместо managerId: «мои заказы» не должно зависеть от того,
  // знает ли интерфейс свой собственный id.
  //
  // Менеджеру фильтр не предлагают — ему его навязывает сервер. Директору
  // и финансисту по работе нужны все заказы, менеджер видит только свои:
  // это не настройка удобства, а решение заказчика, и на клиенте его
  // выключить нечем — параметр mine здесь просто перестаёт что-то решать.
  const managerId = user.role === 'manager'
    ? user.id
    : (String(query.mine ?? '') === '1' ? user.id : 0)

  const view = financeView(user.role)
  const money = canSeeFinance(user.role)
    ? 'f.subtotal, f.total, f.paid, f.due, f.spent, f.profit, f.margin'
    : 'f.subtotal, f.total, f.paid, f.due'

  const { rows } = await db.query(
    `select o.id, o.number, o.created_at, o.deadline, o.status, o.cancelled_at, o.discount_percent, o.comment,
            c.id as client_id, c.name as client_name,
            o.manager_id, u.name as manager_name,
            st.name as status_name, st.milestone,
            (o.deadline < app_today() and o.status < 40 and o.cancelled_at is null) as overdue,
            pr.items as items_total, pr.done as items_done, pr.ratio as progress,
            ${money}
       from orders o
       join clients c        on c.id = o.client_id
       join order_statuses st on st.code = o.status
       join ${view} f         on f.id = o.id
       join order_progress pr  on pr.id = o.id
       left join users u      on u.id = o.manager_id
      where ($1 = '' or o.number ilike '%' || $1 || '%' or c.name ilike '%' || $1 || '%')
        and ($2 = 0 or o.status = $2)
        and ($3 = 0 or c.id = $3)
        and (not $4 or (o.deadline < app_today() and o.status < 40 and o.cancelled_at is null))
        and ($5 = 0 or o.manager_id = $5)
        and ($6 or o.cancelled_at is null)
      order by o.created_at desc, o.id desc`,
    [q, status, clientId, overdue, managerId, showCancelled],
  )
  return rows
})
