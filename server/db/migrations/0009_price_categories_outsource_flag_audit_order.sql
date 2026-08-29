-- Три независимых изменения в одной миграции — все от одного разговора
-- с заказчиком, но друг друга не касаются.

-- 1. Категории прайса — уровень выше группы. «Наружная реклама» → «Баннеры»
--    (группа) → «Баннер по кв. м» (позиция). Группа отвяжется от прежнего
--    NOT NULL пробовать не нужно: она и раньше была nullable через group_id
--    в price_items, а category_id у группы делаем nullable по той же причине —
--    группа без категории просто попадает в «Без категории» на экране.
create table price_categories (
  id bigserial primary key,
  name text not null unique,
  sort int not null default 0
);
alter table price_groups add column category_id bigint references price_categories on delete set null;

-- 2. Закупка и аутсорс — два независимых факта, а не один. Раньше
--    «есть закупочная цена» и «печатает подрядчик» было одним и тем же
--    условием (cost is not null). Теперь у своих позиций тоже может быть
--    себестоимость (бумага, краска) — и это не должно попадать в расход
--    по аутсорсу. is_outsource — отдельный явный флаг для этого расчёта,
--    cost — просто число, которое можно вписать в любом случае.
alter table price_items add column is_outsource boolean not null default false;
-- Данные, загруженные из каталога подрядчика, уже были аутсорсом —
-- переносим прежний смысл поля один раз, дальше поля независимы.
update price_items set is_outsource = true where cost is not null;

-- 3. Журнал по конкретному заказу. Раньше audit_log группировался только
--    по entity/entity_id, и «дать нить событий по заказу X» требовало бы
--    JOIN'а к payments/expenses по их собственному id — a если платёж потом
--    удалили, JOIN его больше не найдёт, и запись о нём пропала бы из ленты,
--    хотя в audit_log она осталась. order_id — прямая ссылка, переживает
--    удаление самой записи (expenses/payments) благодаря on delete set null:
--    строка в журнале никуда не девается, просто теряет связь с заказом,
--    если тот заказ снесли целиком.
alter table audit_log add column order_id bigint references orders on delete set null;
create index on audit_log (order_id, at desc);
