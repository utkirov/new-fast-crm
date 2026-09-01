import type { Db } from '../db/types'

/**
 * Отчёты живут отдельно от роутов: одни и те же цифры отдаются и в JSON,
 * и в Excel, и расходиться они не должны.
 *
 * Период по умолчанию — с первого числа текущего месяца по сегодня, причём
 * «сегодня» берётся из app_today(), а не из часов браузера.
 */
export async function resolvePeriod(db: Db, query: Record<string, unknown>) {
  const today = String((await db.query<{ d: string }>('select app_today()::text d')).rows[0]!.d)
  const iso = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? '')) ? String(v) : null)
  return {
    from: iso(query.from) ?? `${today.slice(0, 8)}01`,
    to: iso(query.to) ?? today,
  }
}

/**
 * Заказы считаются по дате создания, деньги — по датам оплат и расходов.
 * Это разные вещи, и сводить их в одну строку нельзя: заказ мая может быть
 * оплачен в июле.
 */
export async function summaryReport(db: Db, from: string, to: string) {
  const one = async (sql: string, params: unknown[] = []) =>
    (await db.query<any>(sql, params)).rows[0]

  // cancelled_at is null всюду в этом файле — разумное умолчание по открытому
  // вопросу CLAUDE.md об отмене заказа: отменённый заказ не считается ни
  // выручкой, ни долгом ни в одном сквозном отчёте. У себя на странице заказ
  // сохраняет настоящие paid/due — обрезано только здесь, в агрегатах.
  const orders = await one(
    `select count(*)::int                as orders_count,
            coalesce(sum(f.subtotal), 0) as subtotal,
            coalesce(sum(f.total), 0)    as revenue,
            coalesce(sum(f.spent), 0)    as spent,
            coalesce(sum(f.profit), 0)   as profit
       from orders o join order_finance f on f.id = o.id
      where (o.created_at at time zone 'Asia/Tashkent')::date between $1 and $2
        and o.cancelled_at is null`,
    [from, to],
  )

  const cash = await one(
    `select coalesce((select sum(amount) from payments where date between $1 and $2), 0) as paid_in,
            coalesce((select sum(amount) from expenses where date between $1 and $2), 0) as spent_out`,
    [from, to],
  )

  // Долг и просрочка — состояние на сейчас, от выбранного периода не зависят.
  const now = await one(
    `select coalesce((select sum(due) from order_finance f
                        join orders o on o.id = f.id where o.cancelled_at is null), 0) as debt,
            (select count(*)::int from orders
              where deadline < app_today() and status < 40 and cancelled_at is null)   as overdue_count`,
  )

  const byCategory = (await db.query<any>(
    `select c.code, c.name, coalesce(sum(e.amount), 0) as amount
       from expense_categories c
       left join expenses e on e.category = c.code and e.date between $1 and $2
      group by c.code, c.name, c.sort
      having coalesce(sum(e.amount), 0) > 0
      order by sum(e.amount) desc`,
    [from, to],
  )).rows

  // Динамика по дням — через generate_series, а не group by created_at:
  // без него дни без единого заказа просто выпали бы из ряда, и провал
  // на графике выглядел бы как отсутствие данных, а не как «пусто».
  const trend = (await db.query<any>(
    `select d::date::text as day,
            coalesce(sum(f.total), 0) as revenue,
            count(o.id)::int          as orders_count
       from generate_series($1::date, $2::date, interval '1 day') d
       left join orders o on (o.created_at at time zone 'Asia/Tashkent')::date = d::date
                          and o.cancelled_at is null
       left join order_finance f on f.id = o.id
      group by d
      order by d`,
    [from, to],
  )).rows

  // Топ услуг по имени снапшота, а не по price_item_id: позицию могли
  // убрать из прайса, а строка в заказе — и в отчёте — должна остаться.
  const topServices = (await db.query<any>(
    `select i.name_snapshot as name,
            coalesce(sum(i.sum), 0) as revenue,
            sum(i.qty)              as qty,
            count(distinct i.order_id)::int as orders_count
       from order_items i
       join orders o on o.id = i.order_id
      where (o.created_at at time zone 'Asia/Tashkent')::date between $1 and $2
        and o.cancelled_at is null
      group by i.name_snapshot
      order by revenue desc
      limit 8`,
    [from, to],
  )).rows

  const byCategoryRevenue = (await db.query<any>(
    `select coalesce(cat.name, 'Без категории') as name,
            coalesce(sum(i.sum), 0) as revenue
       from order_items i
       join orders o on o.id = i.order_id
       left join price_items pi on pi.id = i.price_item_id
       left join price_groups pg on pg.id = pi.group_id
       left join price_categories cat on cat.id = pg.category_id
      where (o.created_at at time zone 'Asia/Tashkent')::date between $1 and $2
        and o.cancelled_at is null
      group by cat.name
     having coalesce(sum(i.sum), 0) > 0
      order by revenue desc`,
    [from, to],
  )).rows

  const byStatus = (await db.query<any>(
    `select os.code, os.name,
            count(o.id)::int as orders_count
       from order_statuses os
       left join orders o
              on o.status = os.code
             and (o.created_at at time zone 'Asia/Tashkent')::date between $1 and $2
             and o.cancelled_at is null
      group by os.code, os.name
      order by os.code`,
    [from, to],
  )).rows

  const revenue = Number(orders.revenue)
  const ordersCount = Number(orders.orders_count)
  return {
    from,
    to,
    ...orders,
    ...cash,
    ...now,
    margin: revenue > 0 ? Number(orders.profit) / revenue : null,
    avg_order: ordersCount > 0 ? Math.round(revenue / ordersCount) : null,
    expenses_by_category: byCategory,
    trend,
    top_services: topServices,
    by_category: byCategoryRevenue,
    by_status: byStatus,
  }
}

/**
 * Отчёт по клиентам. Заказы и суммы — за период, накопление и действующая
 * скидка — за всё время: накопление по определению не имеет периода.
 */
export async function clientsReport(db: Db, from: string, to: string) {
  const { rows } = await db.query<any>(
    `select c.id, c.name,
            count(o.id)::int             as orders_count,
            coalesce(sum(f.total), 0)    as revenue,
            coalesce(sum(f.paid), 0)     as paid,
            coalesce(sum(f.due), 0)      as debt,
            s.accumulated,
            client_discount(c.id)        as discount
       from clients c
       join client_stats s on s.id = c.id
       left join orders o
              on o.client_id = c.id
             and (o.created_at at time zone 'Asia/Tashkent')::date between $1 and $2
             and o.cancelled_at is null
       left join order_finance f on f.id = o.id
      group by c.id, c.name, s.accumulated
     having count(o.id) > 0 or coalesce(sum(f.due), 0) <> 0
      order by coalesce(sum(f.total), 0) desc, c.name`,
    [from, to],
  )
  return rows
}

/**
 * Кто из менеджеров сколько заказов создал и на какую сумму — за тот же
 * период, что и остальная сводка (по дате создания заказа). Менеджер с
 * нулевой активностью за период тоже строкой — это тоже ответ на вопрос
 * «кто и сколько сделал», а не только у кого есть что показать.
 *
 * spent/profit — тот же класс данных, что и везде: отчёт живёт на
 * «Сводке», куда у менеджера доступа нет, поэтому колонки не вырезаны.
 */
export async function managersReport(db: Db, from: string, to: string) {
  const { rows } = await db.query<any>(
    `select u.id, u.name,
            count(o.id)::int                                       as orders_count,
            coalesce(sum(f.total), 0)                               as revenue,
            coalesce(sum(f.spent), 0)                                as spent,
            coalesce(sum(f.profit), 0)                               as profit,
            coalesce(sum(f.due), 0)                                  as debt,
            count(o.id) filter (where o.deadline < app_today()
                                  and o.status < 40)::int             as overdue_count
       from users u
       left join orders o
              on o.manager_id = u.id
             and (o.created_at at time zone 'Asia/Tashkent')::date between $1 and $2
             and o.cancelled_at is null
       left join order_finance f on f.id = o.id
      where u.role = 'manager'
      group by u.id, u.name
      order by revenue desc, u.name`,
    [from, to],
  )
  return rows
}

/**
 * Источники привлечения. У поля нет периода — как и накопление, это
 * не «сколько приведено за месяц», а «сколько всего стоит за этим именем»
 * с учётом всех заказов клиента за всё время его работы с нами.
 *
 * `referred_by` — свободный текст, не справочник: «Иван» и «иван» лягут
 * в разные строки. Разводить это по написанию — отдельная задача, не эта.
 * Пустое значение не выбрасывается, а идёт своей строкой: «источник не
 * указан» — тоже полезный факт, а не шум для скрытия.
 */
export async function referralsReport(db: Db) {
  const { rows } = await db.query<any>(
    `select nullif(trim(c.referred_by), '') as source,
            count(*)::int              as clients_count,
            coalesce(sum(s.accumulated), 0) as accumulated
       from clients c
       join client_stats s on s.id = c.id
      where c.active
      group by nullif(trim(c.referred_by), '')
      order by accumulated desc, source`,
  )
  return rows
}

/**
 * Отклонения цены от прайса. Отклонение не запрещено — его показывают,
 * чтобы директор видел, где и на сколько менеджеры правят цену под тираж.
 */
export async function deviationsReport(db: Db, from: string, to: string) {
  const { rows } = await db.query<any>(
    `select i.id, o.id as order_id, o.number, o.created_at, c.name as client_name,
            i.name_snapshot, i.unit, i.qty, i.list_price, i.price, i.sum,
            (i.price - i.list_price)                as diff_per_unit,
            round(i.qty * (i.price - i.list_price)) as diff_total,
            -- Доля считается только от ненулевой цены прайса, но саму строку
            -- не выбрасываем: отклонение от нуля — тоже отклонение.
            case when i.list_price > 0
                 then round((i.price - i.list_price) / i.list_price, 4)
            end                                     as diff_share
       from order_items i
       join orders o  on o.id = i.order_id
       join clients c on c.id = o.client_id
      where i.price_changed
        and (o.created_at at time zone 'Asia/Tashkent')::date between $1 and $2
        and o.cancelled_at is null
      order by abs(round(i.qty * (i.price - i.list_price))) desc, i.id`,
    [from, to],
  )
  return rows
}
