-- Аутсорс: часть каталога печатает не наш цех, а подрядчик. У такой позиции
-- два числа: закупочная цена (что платим подрядчику) и наша цена продажи.
-- Прайс подрядчика приходит файлом, наша цена выводится из него наценкой.
--
-- Себестоимость — тот же класс данных, что spent и profit: менеджеру она не
-- видна ни в интерфейсе, ни в ответе API. Роут прайса выбирает колонки
-- поимённо и отдаёт cost только директору и финансисту.
--
-- null означает «печатаем сами» — у своих позиций закупочной цены нет.
alter table price_items add column cost numeric(14,0) check (cost >= 0);
alter table price_tiers add column cost numeric(14,0) check (cost >= 0);

-- Закупочная цена за единицу для количества — зеркало price_for.
-- Тираж без своей себестоимости пропускается: берётся ближайший меньший,
-- у которого она есть, иначе розничная. Так частично заполненная сетка
-- не превращает расход в ноль.
create function cost_for(p_item bigint, p_qty numeric) returns numeric(14,0) language sql stable as $$
  select coalesce(
    (select t.cost from price_tiers t
      where t.price_item_id = p_item and t.min_qty <= p_qty and t.cost is not null
      order by t.min_qty desc limit 1),
    (select p.cost from price_items p where p.id = p_item))
$$;
