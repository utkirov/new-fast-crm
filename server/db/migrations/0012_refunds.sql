-- Возврат денег клиенту — разумное умолчание по открытому вопросу CLAUDE.md,
-- не окончательное решение заказчика.
--
-- Свой журнал, не payments с отрицательной суммой: payments.amount строго
-- положительна намеренно (правило 25), и заводить исключение из CHECK ради
-- одного случая — плохой размен. Тот же приём, что у bonus_redemptions:
-- отдельная таблица, а представления пересчитывают paid/due/накопление.
create table refunds (
  id bigserial primary key,
  order_id bigint not null references orders on delete cascade,
  date date not null default app_today(),
  amount numeric(14,0) not null check (amount > 0),
  note text,
  created_by bigint references users
);
create index on refunds (order_id);

-- order_finance/order_finance_public пересобираются целиком — тот же повод,
-- что и в 0010: новая колонка вставляется не последней, а рядом с paid,
-- CREATE OR REPLACE такое не умеет.
--
-- profit/margin сознательно НЕ трогаются возвратом — это тот самый нерешённый
-- вопрос: должен ли возврат уменьшать прибыль (компания отдала деньги) или
-- это отдельная от контрактной суммы история. Разумное умолчание здесь —
-- ничего не менять, а не гадать; paid/due и накопление клиента возврат
-- уменьшает всегда, тут двух мнений нет.
drop view order_finance_public;
drop view order_finance;

create view order_finance with (security_invoker = true) as
select t.id, t.subtotal, t.total,
       coalesce(p.paid,0) - coalesce(rf.refunded,0)                                       as paid,
       coalesce(rf.refunded,0)                                                             as refunded,
       coalesce(br.redeemed,0)                                                             as bonus_redeemed,
       t.total - (coalesce(p.paid,0) - coalesce(rf.refunded,0)) - coalesce(br.redeemed,0)  as due,
       coalesce(e.spent,0)                                                                 as spent,
       t.total - coalesce(e.spent,0) - coalesce(br.redeemed,0)                             as profit,
       case when t.total > 0
            then round((t.total - coalesce(e.spent,0) - coalesce(br.redeemed,0)) / t.total, 4)
       end                                                                                  as margin
from order_totals t
left join (select order_id, sum(amount) paid     from payments group by 1) p  on p.order_id = t.id
left join (select order_id, sum(amount) spent    from expenses group by 1) e  on e.order_id = t.id
left join (select order_id, sum(amount) redeemed from bonus_redemptions group by 1) br on br.order_id = t.id
left join (select order_id, sum(amount) refunded from refunds group by 1) rf on rf.order_id = t.id;

-- Возврат — не финансовая тайна вроде spent/profit: клиент и так знает,
-- что ему вернули деньги, поэтому идёт и менеджеру, как bonus_redeemed.
create view order_finance_public with (security_invoker = true) as
select id, subtotal, total, paid, refunded, bonus_redeemed, due from order_finance;

-- Накопление клиента уменьшается возвратом — иначе возвращённые деньги
-- продолжали бы тянуть уровень скидки и бонусный счёт, как будто остались
-- у компании. paid_via_system — как было, без вычета: это факт «сколько
-- заплатили», а не «сколько осталось».
create or replace view client_stats with (security_invoker = true) as
select c.id,
       c.start_amount + coalesce(pd.paid, 0) - coalesce(rf.refunded, 0) as accumulated,
       coalesce(pd.paid, 0)                                             as paid_via_system
  from clients c
  left join (
    select o.client_id, sum(p.amount) as paid
      from payments p join orders o on o.id = p.order_id
     group by o.client_id
  ) pd on pd.client_id = c.id
  left join (
    select o.client_id, sum(r.amount) as refunded
      from refunds r join orders o on o.id = r.order_id
     group by o.client_id
  ) rf on rf.client_id = c.id;
