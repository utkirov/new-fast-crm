-- Чек-лист по позициям заказа.
--
-- Заказ идёт не одним куском: в нём бывает семь позиций, и «в работе» ничего
-- не говорит о том, сколько из них уже сделано. Галка и заметка живут на
-- строке состава — там же, где всё остальное про эту работу.
--
-- Прогресс не храним: это доля готовых позиций, а вычисляемые агрегаты по
-- заказу в таблицах не держим (правило проекта). Считает представление.
alter table order_items add column done boolean not null default false;
alter table order_items add column note text;

-- Комментарий к оплате: «за наличные у Азиза», «доплата по счёту 14».
-- Необязателен — большинству оплат пояснять нечего.
alter table payments add column note text;

-- Готовность заказа: сколько позиций из скольких. Заказ без позиций —
-- черновик, и доля у него null, а не ноль: ноль читался бы как «ничего
-- не сделано», хотя делать пока нечего.
create view order_progress with (security_invoker = true) as
select o.id,
       count(i.id)                                  as items,
       count(i.id) filter (where i.done)            as done,
       case when count(i.id) > 0
            then round(count(i.id) filter (where i.done)::numeric / count(i.id), 4)
       end                                          as ratio
from orders o left join order_items i on i.order_id = o.id
group by o.id;
