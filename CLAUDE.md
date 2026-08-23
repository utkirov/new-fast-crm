# CLAUDE.md — INSAFF CRM

CRM для типографии INSAFF (Ташкент). Внутренняя система: заказы, клиенты с накопительной скидкой, финансы по заказу, PDF-чек для клиента.

**Пользователи:** директор, финансист, 2 менеджера, цех. Работают только с офисных компьютеров, браузер Chrome. Мобильной версии нет и не планируется.
**Объём:** 50–150 заказов в месяц, один цех, филиалов нет.
**Язык интерфейса:** русский. Идентификаторы в коде — английские.
**Валюта:** узбекский сум. Хранить целыми числами, копеек нет, `numeric(14,0)`. Никогда не использовать `float` для денег.

Референс интерфейса и логики: `docs/mockup.html` — интерактивный макет со всеми экранами и моковыми данными. Открывается в браузере без сборки. При расхождении макета и этого документа — прав документ.

---

## Стек

| | |
|---|---|
| Фреймворк | Nuxt 4.5 (Vue 3.5, file-based роутинг, Nitro на сервере) |
| Язык | TypeScript, strict |
| Стили | Tailwind CSS 4, токены ниже |
| Состояние | Pinia 4 |
| База данных | PGlite 0.5 (`@electric-sql/pglite`) — Postgres 17, встроенный в Node-процесс, данные в `.data/insaff` |
| Аутентификация | `nuxt-auth-utils`, cookie-сессия, пароли argon2 |
| PDF | `pdfmake` 0.3, генерация на сервере, шрифт IBM Plex Sans встроен в документ |
| Даты | dayjs |
| Excel (фаза 3) | exceljs |

**Vue 4 не существует** — последняя версия `vue@3.5.x`, Nuxt 4.5 сам зависит от `vue ^3.5.40`. Мажорная четвёрка есть у Nuxt и у Pinia, но не у Vue.

Новые зависимости не ставить без согласования. UI-китов (MUI, Ant, shadcn, Nuxt UI) не подключать — вёрстка своя по токенам ниже.

### Почему PGlite и что будет дальше

PGlite — это настоящий Postgres, скомпилированный в WASM и работающий внутри Node-процесса. Никакого Docker и внешнего сервера. Проверено на этой схеме: работают представления, `generated always as ... stored`, `numeric`, plpgsql-триггеры, функции, последовательности.

Следствие: вся схема написана на обычном Postgres SQL и при переезде на Supabase переносится один в один — меняется строка подключения, добавляются RLS-политики. Не использовать ничего, что есть только в PGlite.

Ограничение: одно соединение, запросы выполняются последовательно. При пяти пользователях это не проблема, но длинных транзакций избегать.

---

## Архитектура доступа к данным

**Клиент никогда не обращается к базе напрямую.** Единственная точка входа — Nitro-роуты в `server/api`. Vue и Pinia работают только с этими роутами.

Это заменяет собой RLS из первоначального проекта. RLS здесь неприменима: в PGlite один пользователь БД, разделять права на уровне ролей Postgres нечем. Поэтому:

- **Права проверяются в серверном слое и только там.** `server/utils/auth.ts` даёт `requireUser(event)` и `requireRole(event, 'director', 'finance')`. Каждый роут начинается с такого вызова. Скрытие кнопок в интерфейсе — это удобство, а не защита.
- **Разделение по колонкам делается разными представлениями, а не фильтрацией в коде.** Менеджеру отдаётся `order_finance_public` (`subtotal, total, paid, due`), директору и финансисту — `order_finance` (плюс `spent, profit, margin`). Выбор представления делает сервер по роли. Так расход физически не может попасть в ответ менеджеру.
- **Инварианты, которые должны держаться независимо от кода, живут в триггерах БД.** Сейчас это: фиксация скидки при создании заказа, запрет её последующей правки, запрет смены клиента у заказа, шаг статуса не больше одного. Ролевые правила в триггеры не выносим — база не знает, кто именно пришёл.

При переезде на Supabase серверный слой остаётся, а политики RLS добавляются вторым рубежом.

---

## Доменный словарь

| Термин | Значение в системе |
|---|---|
| Заказ | единица работы, `orders`. Имеет номер, клиента, состав, срок, статус |
| Позиция | строка заказа, `order_items` — что печатаем, сколько, по какой цене |
| Прайс | справочник услуг с одной ценой за единицу, `price_items` |
| Накопление | сумма всех оплат клиента за всё время + стартовая сумма |
| Уровень | порог накопления, дающий процент скидки, `discount_tiers` |
| Чек | PDF-документ для клиента с составом, суммой и сроком |
| Остаток к оплате | сколько клиент ещё должен = сумма договора − оплаты |
| Прибыль | сумма договора − расходы по заказу |
| Аутсорс | работы, отданные стороннему цеху (тиснение, широкоформат, переплёт) |

**Внимание:** «остаток» в этом проекте — два разных числа. Остаток к оплате (дебиторка) и прибыль. Никогда не сводить их в одно поле и не называть одинаково.

---

## Бизнес-правила

Эти правила согласованы с заказчиком. Не менять их по собственной инициативе — при сомнении спросить.

### Скидка

1. `Накоплено = clients.start_amount + SUM(все оплаты по всем заказам клиента)`.
2. Период накопления — **всё время работы**. Никаких скользящих окон и сбросов по годам.
3. Накопление считается **по фактическим оплатам**, не по выставленным суммам. Должник скидку не зарабатывает.
4. `start_amount` вносится вручную директором при заведении клиента — это оборот до внедрения системы. По умолчанию 0.
5. `clients.manual_discount` (nullable) перебивает уровень в любую сторону. Ставит только директор. Допустимо 0–100.
6. **Скидка фиксируется в заказе.** `orders.discount_percent` записывается триггером при создании и после этого не меняется — попытка правки отклоняется базой. Никогда не пересчитывать заказ по текущему уровню клиента. Это единственный способ не сломать закрытые документы при переходе клиента на новый уровень.
7. **Действующий уровень сейчас один: 1% всем, без порога накопления.** `discount_tiers` содержит единственную строку `(0, 1)`. Механизм уровней при этом реализован полностью — добавление порогов в фазе 3 это правка данных, а не кода.
8. Менеджер не переопределяет скидку при создании заказа. Скидка выводится из клиента. Отступление от уровня оформляется через `manual_discount` у клиента, и это право директора.

### Цены

9. Прайс — одна цена за единицу. Тиражных сеток нет.
10. При добавлении позиции в заказ цена из прайса подставляется как значение по умолчанию и **остаётся редактируемой**. Менеджер правит её под тираж.
11. В `order_items` сохраняются `name_snapshot`, `unit` и `list_price` — название, единица и цена прайса на момент создания. Правка прайса не должна менять существующие заказы.
12. `price_changed` — generated-колонка `price <> list_price`. Показывать меткой в карточке заказа и учитывать в отчёте по отклонениям. Не запрещать отклонение, только показывать.
13. Количество может быть дробным — широкоформат считается в м². `qty numeric(12,3)`, строго больше нуля.

### Статусы

14. Четыре статуса, строго по порядку: `10 Новый → 20 В работе → 30 Готов → 40 Выдан`. Возврат на шаг назад разрешён директору.
15. **Нумерация с шагом 10 — сознательно.** Разбивка «В работе» на дизайн / печать / постпечать в скоуп не входит, но когда понадобится, промежуточные статусы встанут на 22, 25 и так далее без перенумерации истории. Справочник `order_statuses` — таблица, а не CHECK и не enum.
16. Статус меняет менеджер или директор. Финансист — нет.
17. Заказ считается просроченным, если `deadline < app_today() AND status < 40`.
18. Каждый статус привязан к клетке статус-шкалы полем `milestone` (1–4). Промежуточные статусы, когда появятся, разделят клетку с базовым — шкала всегда остаётся четырёхклеточной.

### Финансы

19. `subtotal = SUM(round(qty * price))` по позициям. **Округление на уровне строки, а не только итога** — иначе сумма показанных строк не сойдётся с показанным итогом.
20. `total = round(subtotal * (1 - discount_percent / 100.0))` — сумма договора. Делитель именно `100.0`: при `100` Postgres сделает целочисленное деление и скидка всегда выйдет нулевой.
21. `paid = SUM(payments.amount)`, `due = total - paid`.
22. `spent = SUM(expenses.amount)`, `profit = total - spent`, `margin = profit / total` при `total > 0`, иначе `null`.
23. Все эти величины — **представления в БД, а не колонки таблиц**. Не денормализовать. Построчные generated-колонки (`order_items.sum`, `price_changed`) под это правило не попадают: они вычисляются из своей же строки.
24. Расходы привязаны к заказу. Общехозяйственных расходов (аренда, зарплата) в системе нет.
25. Оплаты и расходы строго положительные. Возвраты в текущем скоупе не предусмотрены.

### Даты и часовой пояс

26. Ташкент — UTC+5, сервер по умолчанию в UTC. Прямое `current_date` даст сдвиг на 5 часов: заказ станет просроченным в 05:00 по местному, а вечерняя оплата запишется вчерашним числом.
27. **Единственный источник «сегодня» — функция `app_today()`.** `current_date` в коде и в схеме не использовать. Соединение с БД инициализируется с `set timezone = 'Asia/Tashkent'`.

### Чек

28. Чек скачивается менеджером как PDF и отправляется клиенту в мессенджер. **Публичной ссылки и личного кабинета нет.**
29. Чек собирается **на сервере**, в Nitro-роуте `GET /api/orders/:id/receipt.pdf`. Клиент получает готовый файл. Так расход физически не может утечь в документ, и роут проверяет права до генерации.
30. В чек попадают: реквизиты компании, номер и дата, клиент, таблица позиций, сумма позиций, скидка, к оплате, внесено, остаток, срок готовности, контакты.
31. В чек **никогда** не попадают расходы, себестоимость, прибыль и маржа.
32. Позиции в чеке выводятся в порядке `order_items.sort, id`. Без явной сортировки Postgres не гарантирует порядок строк, и позиции будут прыгать между скачиваниями одного заказа.
33. Язык чека берётся из `clients.lang` (`ru` / `uz`). Узбекские строки — словарь в `server/pdf/i18n.ts`, интерфейс при этом остаётся русским.
34. **Шрифт встраивается в PDF.** Проверено: `pdfmake` принимает `.woff` напрямую, полный `IBMPlexSans-Regular.woff` из `@ibm/plex-sans` покрывает и кириллицу, и узбекскую латиницу, включая `ʻ` (U+02BB) в `oʻ` и `gʻ`.
35. Узбекская латиница пишется через **U+02BB**, а не через апостроф `'` и не через `'` (U+2018). Шрифты часто не содержат этот символ — Roboto, например, не содержит, и `toʻlovi` печатается квадратом. При смене шрифта прогонять проверку покрытия глифов (см. проверочные сценарии).

---

## Роли и права

Роль хранится в `users.role`, значения: `director`, `finance`, `manager`.

| | Директор | Финансист | Менеджер |
|---|---|---|---|
| Заказы: просмотр | да | да | да |
| Заказы: создание и правка | да | нет | да |
| Смена статуса | да | нет | да |
| Возврат статуса на шаг назад | да | нет | нет |
| Вкладка «Финансы» в заказе (расходы, прибыль) | да | да | **нет** |
| Оплаты: добавление | да | да | нет |
| Расходы: добавление и правка | да | да | нет |
| Клиенты | да | просмотр | да |
| Индивидуальная скидка | да | нет | нет |
| Прайс: правка | да | нет | просмотр |
| Сводка | да | да | **нет** |
| Настройки, уровни скидок, пользователи | да | нет | нет |
| Скачать чек | да | да | да |

Менеджер видит на вкладке «Состав» сумму договора, поступило и остаток к оплате. Расходы и прибыль ему недоступны — ни в интерфейсе, ни в ответе API: сервер отдаёт ему `order_finance_public`, где этих колонок нет.

---

## Схема БД

Проверена целиком на PGlite 0.5.7. Живёт в `server/db/migrations/0001_init.sql`.

```sql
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
  inn text,            -- для юрлиц, понадобится для ЭСФ
  bank_details text,
  lang text not null default 'ru' check (lang in ('ru','uz')),
  start_amount numeric(14,0) not null default 0 check (start_amount >= 0),
  manual_discount int check (manual_discount between 0 and 100),  -- null = по уровню
  note text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table discount_tiers (
  id bigserial primary key,
  min_amount numeric(14,0) not null unique check (min_amount >= 0),
  percent int not null check (percent between 0 and 100)
);
-- стартовое значение ровно одно: (0, 1) — 1% всем, без порога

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
  milestone int not null check (milestone between 1 and 4),  -- клетка статус-шкалы
  is_final boolean not null default false
);
-- (10,'Новый',1,false) (20,'В работе',2,false) (30,'Готов',3,false) (40,'Выдан',4,true)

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
  discount_percent int not null check (discount_percent between 0 and 100),  -- ставит триггер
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
  list_price numeric(14,0) not null,   -- цена прайса на момент создания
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
-- paper Бумага, ink Краска / тонер, material Материалы,
-- outsource Аутсорс, delivery Доставка, other Прочее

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
```

Категории расходов — справочник, а не свободный текст. По ним группируются отчёты, и «Краска/тонер» против «Краска / тонер» раздвоило бы категорию.

### Представления

`security_invoker` проставлен сразу: в PGlite он ни на что не влияет, но на Supabase без него представление исполняется с правами владельца и **обходит RLS нижележащих таблиц**. Дописывать его потом — значит один раз выкатить дыру.

```sql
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
```

### Функции и триггеры

```sql
-- действующая скидка: manual_discount, иначе максимальный подходящий уровень
create function client_discount(p_client_id bigint) returns int language sql stable as $$
  select coalesce(
    (select c.manual_discount from clients c where c.id = p_client_id),
    (select coalesce(max(t.percent), 0)
       from discount_tiers t
      where t.min_amount <= (select s.accumulated from client_stats s where s.id = p_client_id)),
    0)
$$;

-- скидка проставляется один раз, при создании
create function orders_set_discount() returns trigger language plpgsql as $$
begin
  if new.discount_percent is null then
    new.discount_percent := client_discount(new.client_id);
  end if;
  return new;
end $$;
create trigger orders_freeze_discount before insert on orders
for each row execute function orders_set_discount();

-- инварианты заказа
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
```

`discount_percent` объявлен `not null`, но триггер `before insert` успевает подставить значение до проверки ограничения — вставка без явной скидки проходит. Явно переданное значение сохраняется как есть: это нужно для импорта исторических заказов, обычный код скидку не передаёт.

Направление смены статуса (вперёд всем, назад только директору) проверяет сервер — база не знает, кто пришёл.

---

## UI: токены и правила

Взяты из макета, менять только по согласованию.

```
--ink:  #16161a    основной текст, шапка, primary-кнопка
--ink70:#55555c    вторичный текст
--ink45:#8a8a92    подписи, метки
--rule: #dcdcd6    линии, границы
--paper:#f1f1ee    фон приложения
--sheet:#ffffff    карточки, таблицы
--c:    #009fe3    cyan
--m:    #e6007e    magenta
--y:    #ffe000    yellow
--k:    #16161a    key / black
--flag: #e30613    просрочка, долг
```

Шрифты: **IBM Plex Sans** — интерфейс, **IBM Plex Mono** — все числа, суммы, номера заказов, даты в таблицах, метки-надзаголовки. Табличные цифры (`font-variant-numeric: tabular-nums`) во всех колонках с суммами.

**Статус-шкала — фирменный элемент.** Статус заказа рисуется четырьмя клетками: жёлтая, голубая, пурпурная, чёрная. Клетки заполняются по мере продвижения (Новый = 1 клетка, Выдан = 4). Это контрольная шкала печатного листа. Не заменять на цветные бейджи, не менять порядок цветов. Число заполненных клеток берётся из `order_statuses.milestone`.

Просроченный заказ: красная полоса слева в строке таблицы + дата срока цветом `--flag`.

Форматирование:
- суммы — `new Intl.NumberFormat('ru-RU')`, суффикс ` сум`, без копеек;
- даты в интерфейсе — `ДД.ММ.ГГГГ`;
- суммы всегда выровнены по правому краю.

Копирайтинг: предложениями, без канцелярита. Кнопка называет действие («Создать заказ», не «Отправить»). Пустое состояние объясняет, что сделать, а не констатирует пустоту.

---

## Фазы

Каждая фаза заканчивается работающим приложением, которое можно показать заказчику. Не начинать следующую, пока предыдущая не собирается и не проходит свои проверочные сценарии.

**Фаза 0 — каркас**
Проект Nuxt 4, Tailwind с токенами и шрифтами. PGlite, раннер миграций, `0001_init.sql`, сиды (пользователи трёх ролей, категории расходов, статусы, уровень 1%, десяток позиций прайса). `nuxt-auth-utils`: вход, выход, сессия. Серверные `requireUser` / `requireRole`. Layout с шапкой, меню собирается по роли. Страницы-заглушки. Формат сумм и дат в `shared/format.ts`.
Результат: можно войти тремя ролями, меню у каждой своё, база создаётся с нуля одной командой.

**Фаза 1 — ядро**
Клиенты: список, карточка, создание, правка, `start_amount` и `manual_discount` у директора. Прайс: список, правка у директора. Заказы: список с фильтрами и поиском, создание, карточка, вкладка «Состав», позиции со снапшотами и меткой отклонения цены, смена статуса, статус-шкала, подсветка просрочки. PDF-чек на сервере, два языка.
Результат: полный цикл заказа без денег.

**Фаза 2 — деньги**
Оплаты и расходы. Вкладка «Финансы» в заказе для директора и финансиста. Разделение `order_finance` / `order_finance_public` в роутах. Остаток к оплате в списке заказов. Дебиторка по клиентам. Накопление клиента и его влияние на скидку новых заказов.
Результат: система считает прибыль и долги.

**Фаза 3 — автоматика и отчёты**
Управление уровнями скидок в настройках (механизм уже работает с фазы 1, здесь появляется интерфейс). Сводка за период. Отчёт по клиентам. Отчёт по отклонениям цен. Экспорт в Excel. `audit_log`. Управление пользователями.

**Фаза 4 — уведомления (опционально)**
Telegram-бот: новый заказ, срок завтра, просрочка, поступила оплата. Планировщик Nitro (`scheduled tasks`), не Supabase Edge Functions.

### Вне скоупа

Не реализовывать, даже если кажется логичным: склад материалов, расчёт себестоимости по нормам, спуск полос, планирование загрузки оборудования, этапы дизайн/печать/постпечать, личный кабинет клиента, публичная ссылка на заказ, мобильная версия, интеграция с 1С, автоматическая выгрузка ЭСФ, тиражные сетки в прайсе, мультивалютность, возвраты и отмена заказа.

Поля `clients.inn` и `clients.bank_details` заводятся сразу — под будущие счета и ЭСФ, но никакой логики вокруг них в текущем скоупе нет.

---

## Проверочные сценарии

Прогонять после своей фазы и всех последующих. Всё, что можно, — автотестами.

**Фаза 0**
1. `npm run db:reset` создаёт базу с нуля, миграции применяются по порядку, повторный запуск не ломает данные.
2. Вход тремя ролями. Меню различается: у менеджера нет «Сводки» и настроек.
3. Прямой запрос `GET /api/expenses` менеджером и гостем возвращает 403.

**Фаза 1**
4. Создать клиента. Действующая скидка — 1%.
5. Создать заказ на этого клиента. В `orders.discount_percent` записалось 1. Номер вида `INS-2026-0001`.
6. Попытка изменить `discount_percent` существующего заказа отклоняется базой.
7. Поставить клиенту `manual_discount = 10`. Скидка становится 10%. Новый заказ создаётся с 10, старый остаётся с 1.
8. В заказе изменить цену позиции руками. Появляется метка отклонения, `list_price` не изменился.
9. Изменить цену в прайсе. Суммы в уже созданных заказах не изменились.
10. Заказ с `deadline` вчера и статусом «В работе» подсвечен как просроченный и попадает в фильтр. Проверить в 23:30 по Ташкенту, что дата не съехала на сутки.
11. Попытка перевести статус с 10 сразу на 40 отклоняется. Менеджер не может вернуть статус назад, директор может.
12. Скачать чек по клиенту с `lang = 'uz'`: текст на узбекском, расходов в документе нет.
13. Скачать один и тот же чек дважды — порядок позиций совпадает.
14. Автотест покрытия глифов: прогнать все строки шаблона чека через `fontkit.layout()` для каждого встраиваемого начертания, упасть при любом глифе с `id === 0`. Проверяет `ʻ` (U+02BB), `№`, кириллицу.

**Фаза 2**
15. Оплатить заказ полностью. Остаток к оплате = 0, клиент исчез из списка должников.
16. Войти менеджером: вкладки «Финансы» нет, `GET /api/orders/:id/finance` возвращает 403, а в теле `GET /api/orders/:id` нет полей `spent`, `profit`, `margin`.
17. Сумма показанных строк заказа совпадает с показанным `subtotal` при дробном количестве (например 12.5 м² по 87 500).
18. Довести накопление клиента оплатами. Значение `client_stats.accumulated` растёт, но заказы, созданные раньше, свою скидку не меняют.

**Фаза 3**
19. Добавить уровень `(15 000 000, 3)`. Клиент с накоплением выше порога получает 3% в новых заказах, старые остаются с 1%.

---

## Открытые вопросы к заказчику

Не решать самостоятельно.

1. **Порядок цветов статус-шкалы.** В исходном ТЗ он назван «CMYK», а перечислен как жёлтая → голубая → пурпурная → чёрная, то есть YCMK. Сейчас реализуем как перечислено. Подтвердить.
2. **Отмена заказа.** Механизма нет: заказ можно только двигать вперёд до «Выдан». Единственный способ убрать ошибочный заказ — удалить его вместе с оплатами. При 50–150 заказах в месяц отмены неизбежны. Нужен ли статус «Отменён»?
3. **Возвраты денег клиенту.** `payments.amount` строго положительна. Если возвраты бывают, нужно решить, уменьшают ли они накопление и, соответственно, уровень скидки.
4. **`payments.kind`.** Разделение prepay/postpay задаётся вручную. Нужно правило, иначе менеджеры заполнят по-разному. Предлагаю: prepay — до выдачи заказа, postpay — после.

---

## Правила работы

- Скоуп не расширять. Если в процессе видна полезная функция вне списка фаз — предложить текстом, не реализовывать.
- Бизнес-правила из раздела выше не менять самостоятельно. Расхождение или неоднозначность — задать вопрос.
- Вычисляемые агрегаты по заказу не хранить в таблицах. Только представления и функции.
- Права проверять в серверных роутах. Скрытие элементов интерфейса — не защита.
- Клиентский код не обращается к БД. Только `server/api`.
- Миграции — отдельными нумерованными файлами в `server/db/migrations`, только вперёд. Правку уже применённой миграции оформлять новым файлом.
- «Сегодня» — только `app_today()`, никогда `current_date` и никогда `new Date()` на клиенте для бизнес-логики.
- Деньги — целые, `numeric(14,0)`, округление на уровне строки. Никакого `float`.
- Компонент больше ~200 строк разбивать. Бизнес-логику держать в composables и функциях БД, не в шаблоне.
- Все строки интерфейса — в коде на русском, без i18n-библиотеки. Двуязычен только шаблон чека.
- Перед коммитом: `npm run build` и `npm run typecheck` без ошибок.

## Команды

```bash
npm run dev          # локальная разработка
npm run build        # продакшн-сборка
npm run typecheck    # nuxi typecheck
npm run db:migrate   # применить новые миграции
npm run db:seed      # заполнить справочники и демо-данные
npm run db:reset     # снести .data и собрать базу заново
npm run test         # проверочные сценарии
```

## Структура

```
app/
  pages/          index, login, orders/, clients/, price, summary, settings
  components/     StatusStrip, таблицы, модалки, поля
  composables/
  stores/         pinia
  assets/css/     tailwind.css, токены, шрифты
server/
  api/            orders/, clients/, price/, payments/, expenses/, auth/
  db/
    migrations/   0001_init.sql, ...
    client.ts     singleton PGlite, set timezone при инициализации
    migrate.ts    раннер + таблица _migrations
    seed.ts
  pdf/            receipt.ts, i18n.ts, fonts/
  utils/          auth.ts (requireUser, requireRole), money.ts
shared/           типы, format.ts
docs/mockup.html
.data/            база PGlite, в git не попадает
```
