-- Ссылка на позицию прайса рядом со снапшотом.
--
-- Снапшоты (name_snapshot, unit, list_price) остаются главными: заказ ими и живёт.
-- Ссылка нужна форме — без неё состав приходится сопоставлять с прайсом по имени,
-- и после переименования услуги строка теряет связь. Nullable и on delete set null:
-- позицию прайса могут удалить, заказ от этого не должен разъехаться.
alter table order_items
  add column price_item_id bigint references price_items on delete set null;

create index on order_items (price_item_id);
