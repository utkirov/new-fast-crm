-- Единственный источник «сегодня». Сервер в UTC, Ташкент в UTC+5:
-- прямое current_date сдвинуло бы просрочку и даты оплат на 5 часов.
create function app_today() returns date language sql stable as
$$ select (now() at time zone 'Asia/Tashkent')::date $$;

create table users (
  id bigserial primary key,
  login text not null unique,
  password_hash text not null,
  name text not null,
  role text not null check (role in ('director','finance','manager')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table clients (
  id bigserial primary key,
  name text not null,
  type text not null check (type in ('legal','person')),
  phone text,
  inn text,
  bank_details text,
  lang text not null default 'ru' check (lang in ('ru','uz')),
  start_amount numeric(14,0) not null default 0 check (start_amount >= 0),
  manual_discount int check (manual_discount between 0 and 100),
  note text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table discount_tiers (
  id bigserial primary key,
  min_amount numeric(14,0) not null unique check (min_amount >= 0),
  percent int not null check (percent between 0 and 100)
);

create table price_items (
  id bigserial primary key,
  name text not null,
  unit text not null default 'шт',
  price numeric(14,0) not null check (price >= 0),
  active boolean not null default true
);

create table order_statuses (
  code int primary key,
  name text not null,
  milestone int not null check (milestone between 1 and 4),
  is_final boolean not null default false
);

create sequence order_number_seq;
create function next_order_number() returns text language sql as
$$ select 'INS-' || to_char(app_today(),'YYYY') || '-' || lpad(nextval('order_number_seq')::text, 4, '0') $$;

create table orders (
  id bigserial primary key,
  number text not null unique default next_order_number(),
  client_id bigint not null references clients,
  manager_id bigint references users,
  created_at timestamptz not null default now(),
  deadline date not null,
  status int not null default 10 references order_statuses(code),
  discount_percent int not null check (discount_percent between 0 and 100),
  comment text
);
create index on orders (client_id);
create index on orders (deadline);
create index on orders (status);

create table order_items (
  id bigserial primary key,
  order_id bigint not null references orders on delete cascade,
  sort int not null default 0,
  name_snapshot text not null,
  unit text not null,
  qty numeric(12,3) not null check (qty > 0),
  list_price numeric(14,0) not null,
  price numeric(14,0) not null check (price >= 0),
  sum numeric(14,0) generated always as (round(qty * price)) stored,
  price_changed boolean generated always as (price <> list_price) stored
);
create index on order_items (order_id, sort, id);

create table payments (
  id bigserial primary key,
  order_id bigint not null references orders on delete cascade,
  date date not null default app_today(),
  amount numeric(14,0) not null check (amount > 0),
  kind text not null check (kind in ('prepay','postpay')),
  method text not null check (method in ('cash','transfer','card')),
  created_by bigint references users
);
create index on payments (order_id);

create table expense_categories (
  code text primary key,
  name text not null,
  sort int not null default 0
);

create table expenses (
  id bigserial primary key,
  order_id bigint not null references orders on delete cascade,
  date date not null default app_today(),
  category text not null references expense_categories(code),
  amount numeric(14,0) not null check (amount > 0),
  note text,
  created_by bigint references users
);
create index on expenses (order_id);

-- security_invoker: в PGlite ни на что не влияет, но на Supabase без него
-- представление исполняется с правами владельца и обходит RLS таблиц.
create view order_totals with (security_invoker = true) as
select o.id,
       coalesce(sum(i.sum),0)                                          as subtotal,
       round(coalesce(sum(i.sum),0) * (1 - o.discount_percent/100.0))  as total
from orders o left join order_items i on i.order_id = o.id
group by o.id;

create view order_finance with (security_invoker = true) as
select t.id, t.subtotal, t.total,
       coalesce(p.paid,0)              as paid,
       t.total - coalesce(p.paid,0)    as due,
       coalesce(e.spent,0)             as spent,
       t.total - coalesce(e.spent,0)   as profit,
       case when t.total > 0
            then round((t.total - coalesce(e.spent,0)) / t.total, 4)
       end                             as margin
from order_totals t
left join (select order_id, sum(amount) paid  from payments group by 1) p on p.order_id = t.id
left join (select order_id, sum(amount) spent from expenses group by 1) e on e.order_id = t.id;

-- то, что видит менеджер: без spent, profit, margin
create view order_finance_public with (security_invoker = true) as
select id, subtotal, total, paid, due from order_finance;

create view client_stats with (security_invoker = true) as
select c.id,
       c.start_amount + coalesce(sum(p.amount),0) as accumulated,
       coalesce(sum(p.amount),0)                  as paid_via_system
from clients c
left join orders o on o.client_id = c.id
left join payments p on p.order_id = o.id
group by c.id, c.start_amount;

create function client_discount(p_client_id bigint) returns int language sql stable as $$
  select coalesce(
    (select c.manual_discount from clients c where c.id = p_client_id),
    (select coalesce(max(t.percent), 0)
       from discount_tiers t
      where t.min_amount <= (select s.accumulated from client_stats s where s.id = p_client_id)),
    0)
$$;

-- скидка проставляется один раз, при создании заказа
create function orders_set_discount() returns trigger language plpgsql as $$
begin
  if new.discount_percent is null then
    new.discount_percent := client_discount(new.client_id);
  end if;
  return new;
end $$;
create trigger orders_freeze_discount before insert on orders
for each row execute function orders_set_discount();

-- инварианты заказа. Ролевые правила проверяет сервер: база не знает, кто пришёл.
create function orders_guard() returns trigger language plpgsql as $$
begin
  if new.discount_percent <> old.discount_percent then
    raise exception 'Скидка зафиксирована при создании заказа и не пересчитывается';
  end if;
  if new.client_id <> old.client_id then
    raise exception 'Клиент заказа не меняется';
  end if;
  if new.status <> old.status and abs(new.status - old.status) > 10 then
    raise exception 'Статус меняется только на один шаг: % -> %', old.status, new.status;
  end if;
  return new;
end $$;
create trigger orders_invariants before update on orders
for each row execute function orders_guard();
