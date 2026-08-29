-- Бонусный счёт клиента заменяет собой прежнюю мгновенную скидку 1%.
-- Решение заказчика: 1% больше не уменьшает сумму заказа при создании,
-- а копится с каждой оплаты на отдельный счёт клиента и тратится потом,
-- на любом будущем заказе — целиком или частично.

-- discount_tiers — это и есть механизм скидки; правка данных, а не кода,
-- ровно как задумано в правиле 7: порог остаётся (0, было 1), ставим 0.
-- Существующие заказы свою скидку не меняют — discount_percent заморожен
-- триггером, эта строка на них не действует. manual_discount у клиента
-- по-прежнему работает поверх, если директор решит дать скидку сразу.
update discount_tiers set percent = 0 where min_amount = 0;

-- Списание бонуса — свой журнал, не payments и не expenses:
--   payments.amount увеличил бы client_stats.accumulated, а значит и сам
--   бонусный счёт — списал бонус, а он тут же вырос ещё на 1% от списанного;
--   expenses — это то, что компания платит подрядчику или за материалы,
--   а не деньги, которых клиент не донёс.
create table bonus_redemptions (
  id bigserial primary key,
  order_id bigint not null references orders on delete cascade,
  client_id bigint not null references clients,
  date date not null default app_today(),
  amount numeric(14,0) not null check (amount > 0),
  created_by bigint references users
);
create index on bonus_redemptions (order_id);
create index on bonus_redemptions (client_id);

-- Бонусный счёт — представление, а не хранимое число, тем же приёмом,
-- что client_stats.accumulated: earned и spent всегда можно пересчитать
-- из payments и bonus_redemptions, хранить готовый баланс незачем.
-- round на уровне каждой оплаты, а не только итога — то же правило 19,
-- что для сумм строк заказа: сумма по отдельным начислениям обязана
-- сойтись с общим earned.
create view client_bonus with (security_invoker = true) as
select c.id,
       coalesce(pb.earned, 0)                          as earned,
       coalesce(rb.spent, 0)                            as spent,
       coalesce(pb.earned, 0) - coalesce(rb.spent, 0)   as balance
  from clients c
  left join (
    select o.client_id, sum(round(p.amount * 0.01)) as earned
      from payments p join orders o on o.id = p.order_id
     group by o.client_id
  ) pb on pb.client_id = c.id
  left join (
    select client_id, sum(amount) as spent from bonus_redemptions group by client_id
  ) rb on rb.client_id = c.id;

-- order_finance/order_finance_public пересобираются целиком: bonus_redeemed
-- входит и в due (клиент должен меньше — часть погашена бонусом), и в profit
-- (компания реально недополучила эти деньги, тот же эффект, что раньше давала
-- скидка, только момент признания сдвинут на заказ, где бонус потратили).
drop view order_finance_public;
drop view order_finance;

create view order_finance with (security_invoker = true) as
select t.id, t.subtotal, t.total,
       coalesce(p.paid,0)                                              as paid,
       coalesce(br.redeemed,0)                                          as bonus_redeemed,
       t.total - coalesce(p.paid,0) - coalesce(br.redeemed,0)          as due,
       coalesce(e.spent,0)                                              as spent,
       t.total - coalesce(e.spent,0) - coalesce(br.redeemed,0)          as profit,
       case when t.total > 0
            then round((t.total - coalesce(e.spent,0) - coalesce(br.redeemed,0)) / t.total, 4)
       end                                                               as margin
from order_totals t
left join (select order_id, sum(amount) paid     from payments group by 1) p  on p.order_id = t.id
left join (select order_id, sum(amount) spent    from expenses group by 1) e  on e.order_id = t.id
left join (select order_id, sum(amount) redeemed from bonus_redemptions group by 1) br on br.order_id = t.id;

-- Списанный бонус — не финансовая тайна вроде spent/profit: клиент и так
-- увидит его в чеке и в кабинете, поэтому идёт и менеджеру.
create view order_finance_public with (security_invoker = true) as
select id, subtotal, total, paid, bonus_redeemed, due from order_finance;
