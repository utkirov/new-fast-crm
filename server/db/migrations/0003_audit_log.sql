-- Журнал действий. Пишет его серверный слой, а не триггеры: база не знает,
-- кто пришёл, — то же самое, почему ролевые правила живут в роутах.
create table audit_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  user_id bigint references users on delete set null,
  -- Имя снапшотом: пользователя переименуют или отключат, а журнал должен
  -- остаться читаемым через год.
  user_name text not null,
  action text not null check (action in ('create','update','delete')),
  entity text not null,
  entity_id bigint,
  summary text not null
);
create index on audit_log (at desc);
create index on audit_log (entity, entity_id);
