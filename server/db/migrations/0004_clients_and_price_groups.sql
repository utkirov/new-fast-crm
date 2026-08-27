-- Клиент: контакты и происхождение.
-- Физлицо и юрлицо живут в одной таблице — различаются набором заполненных
-- полей, а не отдельной сущностью: заказ ссылается на клиента одинаково.
alter table clients add column telegram text;         -- @username без ссылки
alter table clients add column referred_by text;      -- кто привёл
alter table clients add column birthday date;
alter table clients add column contact_name text;     -- ответственное лицо у юрлица
alter table clients add column contact_role text;     -- его должность

-- Прайс: группа услуг.
create table price_groups (
  id bigserial primary key,
  name text not null unique,
  sort int not null default 0
);
alter table price_items add column group_id bigint references price_groups on delete set null;
create index on price_items (group_id, name);

-- Тиражи. Есть строки — цена берётся по тиражу; нет — по рознице
-- (price_items.price). min_qty читается как «от такого количества».
create table price_tiers (
  id bigserial primary key,
  price_item_id bigint not null references price_items on delete cascade,
  min_qty numeric(12,3) not null check (min_qty > 0),
  price numeric(14,0) not null check (price >= 0),
  unique (price_item_id, min_qty)
);
create index on price_tiers (price_item_id, min_qty);

-- Цена за единицу для конкретного количества: самый большой подходящий тираж,
-- иначе розница. Функция одна на всё приложение, чтобы прайс, состав заказа
-- и отчёт по отклонениям считали одинаково.
create function price_for(p_item bigint, p_qty numeric) returns numeric(14,0) language sql stable as $$
  select coalesce(
    (select t.price from price_tiers t
      where t.price_item_id = p_item and t.min_qty <= p_qty
      order by t.min_qty desc limit 1),
    (select p.price from price_items p where p.id = p_item),
    0)
$$;
