import type { PGlite } from '@electric-sql/pglite'

/**
 * Отчёты живут отдельно от роутов: одни и те же цифры отдаются и в JSON,
 * и в Excel, и расходиться они не должны.
 *
 * Период по умолчанию — с первого числа текущего месяца по сегодня, причём
 * «сегодня» берётся из app_today(), а не из часов браузера.
 */
export async function resolvePeriod(db: PGlite, query: Record<string, unknown>) {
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
export async function summaryReport(db: PGlite, from: string, to: string) {
  const one = async (sql: string, params: unknown[] = []) =>
    (await db.query<any>(sql, params)).rows[0]

  const orders = await one(
    `select count(*)::int                as orders_count,
            coalesce(sum(f.subtotal), 0) as subtotal,
            coalesce(sum(f.total), 0)    as revenue,
            coalesce(sum(f.spent), 0)    as spent,
            coalesce(sum(f.profit), 0)   as profit
       from orders o join order_finance f on f.id = o.id
      where (o.created_at at time zone 'Asia/Tashkent')::date between $1 and $2`,
    [from, to],
  )

  const cash = await one(
    `select coalesce((select sum(amount) from payments where date between $1 and $2), 0) as paid_in,
            coalesce((select sum(amount) from expenses where date between $1 and $2), 0) as spent_out`,
    [from, to],
  )

  // Долг и просрочка — состояние на сейчас, от выбранного периода не зависят.
  const now = await one(
    `select coalesce((select sum(due) from order_finance), 0)                       as debt,
            (select count(*)::int from orders
              where deadline < app_today() and status < 40)                          as overdue_count`,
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

  const revenue = Number(orders.revenue)
  return {
    from,
    to,
    ...orders,
    ...cash,
    ...now,
    margin: revenue > 0 ? Number(orders.profit) / revenue : null,
    expenses_by_category: byCategory,
  }
}

/**
 * Отчёт по клиентам. Заказы и суммы — за период, накопление и действующая
 * скидка — за всё время: накопление по определению не имеет периода.
 */
export async function clientsReport(db: PGlite, from: string, to: string) {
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
       left join order_finance f on f.id = o.id
      group by c.id, c.name, s.accumulated
     having count(o.id) > 0 or coalesce(sum(f.due), 0) <> 0
      order by coalesce(sum(f.total), 0) desc, c.name`,
    [from, to],
  )
  return rows
}

/**
 * Отклонения цены от прайса. Отклонение не запрещено — его показывают,
 * чтобы директор видел, где и на сколько менеджеры правят цену под тираж.
 */
export async function deviationsReport(db: PGlite, from: string, to: string) {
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
      order by abs(round(i.qty * (i.price - i.list_price))) desc, i.id`,
    [from, to],
  )
  return rows
}
