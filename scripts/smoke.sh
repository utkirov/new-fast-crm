#!/usr/bin/env bash
# Права проверяются сервером, а не интерфейсом. Скрытая кнопка — не защита,
# поэтому здесь всё стучится в API напрямую.
#
# Запускать при поднятом `pnpm run dev`:  pnpm run test:smoke [базовый-url]
set -u
B="${1:-http://127.0.0.1:3000}"
fail=0

code () { curl -s --noproxy '*' -o /dev/null -w '%{http_code}' "$@"; }
body () { curl -s --noproxy '*' "$@"; }

# Ответ приходит с отступами, поэтому пробелы и переводы строк сначала убираем.
id_of () { tr -d '[:space:]' | grep -o '"id":[0-9]*' | grep -o '[0-9]*'; }

login () {
  code -c "$2" -X POST "$B/api/auth/login" \
    -H 'content-type: application/json' -d "{\"login\":\"$1\",\"password\":\"$1\"}"
}

check () {
  if [ "$2" = "$3" ]; then
    echo "  ok      $3  — $1"
  else
    echo "  ПРОВАЛ  ожидали $2, получили $3  — $1"
    fail=1
  fi
}

echo "Проверка прав на $B"
echo "Фаза 0 — вход и разделение ролей"
check "гость: расходы закрыты"      401 "$(code "$B/api/expenses")"
check "менеджер: вход"              200 "$(login manager /tmp/insaff-mgr.jar)"
check "менеджер: расходы закрыты"   403 "$(code -b /tmp/insaff-mgr.jar "$B/api/expenses")"
check "финансист: вход"             200 "$(login finance /tmp/insaff-fin.jar)"
check "финансист: расходы открыты"  200 "$(code -b /tmp/insaff-fin.jar "$B/api/expenses")"
check "директор: вход"              200 "$(login director /tmp/insaff-dir.jar)"
check "директор: расходы открыты"   200 "$(code -b /tmp/insaff-dir.jar "$B/api/expenses")"
check "неверный пароль отклонён"    401 "$(code -X POST "$B/api/auth/login" \
  -H 'content-type: application/json' -d '{"login":"director","password":"wrong"}')"
check "несуществующий логин"        401 "$(code -X POST "$B/api/auth/login" \
  -H 'content-type: application/json' -d '{"login":"nobody","password":"x"}')"

echo "Фаза 1 — клиенты, прайс, заказы, чек"

# Готовим данные директором: клиент и заказ со сроком на сегодня.
# Имена латиницей не для красоты: curl в Git Bash на Windows портит кириллицу
# в -d ещё до отправки, и в базе оседали бы «?????». Скрипт проверяет коды
# ответов, а не текст, поэтому ASCII здесь достаточно.
today=$(date +%Y-%m-%d)
client=$(body -b /tmp/insaff-dir.jar -X POST "$B/api/clients" \
  -H 'content-type: application/json' \
  -d '{"name":"Smoke Client","type":"legal","lang":"ru"}' | id_of)
# Заказ создаёт менеджер, а не директор: manager_id проставляется по тому,
# кто вызвал POST, и дальнейшие проверки «менеджер видит свой заказ» ниже
# были бы неправдой, если бы заказ формально принадлежал директору.
order=$(body -b /tmp/insaff-mgr.jar -X POST "$B/api/orders" \
  -H 'content-type: application/json' \
  -d "{\"clientId\":$client,\"deadline\":\"$today\",\"items\":[{\"priceItemId\":1,\"qty\":100}]}" | id_of)

if [ -z "${order:-}" ]; then
  echo "  ПРОВАЛ  не удалось создать заказ директором — дальше проверять нечего"
  exit 1
fi
echo "  (создан клиент $client, заказ $order)"

check "гость: заказы закрыты"        401 "$(code "$B/api/orders")"
check "гость: чек закрыт"            401 "$(code "$B/api/orders/$order/receipt.pdf")"
check "менеджер: чек доступен"       200 "$(code -b /tmp/insaff-mgr.jar "$B/api/orders/$order/receipt.pdf")"
check "финансист: чек доступен"      200 "$(code -b /tmp/insaff-fin.jar "$B/api/orders/$order/receipt.pdf")"

# Менеджеру отдаётся order_finance_public: колонок расхода в ответе нет физически.
if body -b /tmp/insaff-mgr.jar "$B/api/orders/$order" | grep -q '"spent"'; then
  echo "  ПРОВАЛ  в ответе менеджеру есть spent — отдаётся не то представление"
  fail=1
else
  echo "  ok      нет spent  — менеджер получает order_finance_public"
fi

check "финансист: создать заказ нельзя"  403 "$(code -b /tmp/insaff-fin.jar -X POST "$B/api/orders" \
  -H 'content-type: application/json' -d "{\"clientId\":$client,\"deadline\":\"$today\"}")"
check "финансист: сменить статус нельзя" 403 "$(code -b /tmp/insaff-fin.jar -X PATCH "$B/api/orders/$order/status" \
  -H 'content-type: application/json' -d '{"status":20}')"
check "менеджер: правка прайса закрыта"  403 "$(code -b /tmp/insaff-mgr.jar -X POST "$B/api/price" \
  -H 'content-type: application/json' -d '{"name":"Smoke Item","unit":"pcs","price":1}')"
check "менеджер: индивидуальная скидка закрыта" 403 "$(code -b /tmp/insaff-mgr.jar -X PATCH "$B/api/clients/$client" \
  -H 'content-type: application/json' \
  -d '{"name":"Smoke Client","type":"legal","lang":"ru","manual_discount":50}')"

check "менеджер: шаг вперёд разрешён" 200 "$(code -b /tmp/insaff-mgr.jar -X PATCH "$B/api/orders/$order/status" \
  -H 'content-type: application/json' -d '{"status":20}')"
check "менеджер: шаг назад запрещён"  403 "$(code -b /tmp/insaff-mgr.jar -X PATCH "$B/api/orders/$order/status" \
  -H 'content-type: application/json' -d '{"status":10}')"
check "директор: шаг назад разрешён"  200 "$(code -b /tmp/insaff-dir.jar -X PATCH "$B/api/orders/$order/status" \
  -H 'content-type: application/json' -d '{"status":10}')"
check "через ступень нельзя никому"   400 "$(code -b /tmp/insaff-dir.jar -X PATCH "$B/api/orders/$order/status" \
  -H 'content-type: application/json' -d '{"status":40}')"

echo "Фаза 2 — деньги закрыты от менеджера"
check "менеджер: финансы заказа закрыты"  403 "$(code -b /tmp/insaff-mgr.jar "$B/api/orders/$order/finance")"

# Чек-лист двигают те же, кто двигает статус. Позиция взята несуществующая
# намеренно: роль проверяется до поиска строки, поэтому у допущенного ответ
# 404 «позиции нет», а у недопущенного — 403. Так видно именно границу прав.
check "менеджер: чек-лист открыт"       404 "$(code -b /tmp/insaff-mgr.jar -X PATCH "$B/api/orders/$order/checklist"   -H 'content-type: application/json' -d '{"itemId":999999,"done":true}')"
check "финансист: чек-лист закрыт"      403 "$(code -b /tmp/insaff-fin.jar -X PATCH "$B/api/orders/$order/checklist"   -H 'content-type: application/json' -d '{"itemId":999999,"done":true}')"
check "менеджер: категории расходов закрыты" 403 "$(code -b /tmp/insaff-mgr.jar "$B/api/expense-categories")"
check "менеджер: внести оплату нельзя"    403 "$(code -b /tmp/insaff-mgr.jar -X POST "$B/api/orders/$order/payments"   -H 'content-type: application/json' -d '{"amount":1000,"kind":"prepay","method":"cash"}')"
check "менеджер: добавить расход нельзя"  403 "$(code -b /tmp/insaff-mgr.jar -X POST "$B/api/orders/$order/expenses"   -H 'content-type: application/json' -d '{"category":"paper","amount":1000}')"
check "финансист: финансы заказа открыты" 200 "$(code -b /tmp/insaff-fin.jar "$B/api/orders/$order/finance")"
check "директор: финансы заказа открыты"  200 "$(code -b /tmp/insaff-dir.jar "$B/api/orders/$order/finance")"

# Заказ на 100 визиток по 500 со скидкой 1% — сумма договора 49 500.
check "финансист: оплата принята"         200 "$(code -b /tmp/insaff-fin.jar -X POST "$B/api/orders/$order/payments"   -H 'content-type: application/json' -d '{"amount":49500,"kind":"prepay","method":"transfer"}')"
check "финансист: расход принят"          200 "$(code -b /tmp/insaff-fin.jar -X POST "$B/api/orders/$order/expenses"   -H 'content-type: application/json' -d '{"category":"paper","amount":12000,"note":"Smoke expense"}')"
check "оплата нулём отклонена"            400 "$(code -b /tmp/insaff-fin.jar -X POST "$B/api/orders/$order/payments"   -H 'content-type: application/json' -d '{"amount":0,"kind":"prepay","method":"cash"}')"

if body -b /tmp/insaff-mgr.jar "$B/api/orders/$order" | tr -d '[:space:]' | grep -q '"due":"0"'; then
  echo "  ok      остаток 0  — полная оплата закрыла заказ"
else
  echo "  ПРОВАЛ  после полной оплаты остаток не обнулился"
  fail=1
fi

echo "Фаза 3 — отчёты и настройки"
check "менеджер: сводка закрыта"          403 "$(code -b /tmp/insaff-mgr.jar "$B/api/reports/summary")"
check "менеджер: отчёт по клиентам закрыт" 403 "$(code -b /tmp/insaff-mgr.jar "$B/api/reports/clients")"
check "менеджер: выгрузка закрыта"        403 "$(code -b /tmp/insaff-mgr.jar "$B/api/reports/export?report=summary")"
check "менеджер: уровни скидок закрыты"   403 "$(code -b /tmp/insaff-mgr.jar "$B/api/discount-tiers")"
check "менеджер: пользователи закрыты"    403 "$(code -b /tmp/insaff-mgr.jar "$B/api/users")"
check "менеджер: журнал закрыт"           403 "$(code -b /tmp/insaff-mgr.jar "$B/api/audit")"

check "финансист: сводка открыта"         200 "$(code -b /tmp/insaff-fin.jar "$B/api/reports/summary")"
check "финансист: отклонения открыты"     200 "$(code -b /tmp/insaff-fin.jar "$B/api/reports/deviations")"
check "финансист: выгрузка открыта"       200 "$(code -b /tmp/insaff-fin.jar "$B/api/reports/export?report=clients")"
check "финансист: уровни скидок закрыты"  403 "$(code -b /tmp/insaff-fin.jar "$B/api/discount-tiers")"
check "финансист: пользователи закрыты"   403 "$(code -b /tmp/insaff-fin.jar "$B/api/users")"

check "директор: уровни скидок открыты"   200 "$(code -b /tmp/insaff-dir.jar "$B/api/discount-tiers")"
check "директор: пользователи открыты"    200 "$(code -b /tmp/insaff-dir.jar "$B/api/users")"
check "директор: журнал открыт"           200 "$(code -b /tmp/insaff-dir.jar "$B/api/audit")"
check "короткий пароль отклонён"          400 "$(code -b /tmp/insaff-dir.jar -X POST "$B/api/users"   -H 'content-type: application/json' -d '{"login":"tiny","name":"Tiny","role":"manager","password":"123"}')"
check "занятый логин отклонён"            400 "$(code -b /tmp/insaff-dir.jar -X POST "$B/api/users"   -H 'content-type: application/json' -d '{"login":"manager","name":"Dup","role":"manager","password":"longenough1"}')"

# Директор не должен уметь запереть сам себя: id 1 — демо-директор из сидов.
check "директор не отключает сам себя"    400 "$(code -b /tmp/insaff-dir.jar -X PATCH "$B/api/users/1"   -H 'content-type: application/json' -d '{"name":"Demo","role":"director","active":false}')"
check "директор не снимает с себя роль"   400 "$(code -b /tmp/insaff-dir.jar -X PATCH "$B/api/users/1"   -H 'content-type: application/json' -d '{"name":"Demo","role":"manager","active":true}')"

# ── Менеджер видит только свои заказы ────────────────────────────────────
# $order выше создан менеджером — то, что менеджер и так может его видеть,
# уже проверено чек-листом и статусом. Здесь — обратная сторона: заказ
# другого автора должен быть для него как несуществующий.
echo "Менеджер: свои заказы"

other_order=$(body -b /tmp/insaff-dir.jar -X POST "$B/api/orders" \
  -H 'content-type: application/json' \
  -d "{\"clientId\":$client,\"deadline\":\"$today\"}" | id_of)

check "менеджер: чужой заказ не открывается"     404 "$(code -b /tmp/insaff-mgr.jar "$B/api/orders/$other_order")"
check "менеджер: чужой чек не скачивается"       404 "$(code -b /tmp/insaff-mgr.jar "$B/api/orders/$other_order/receipt.pdf")"
check "менеджер: статус чужого не меняется"      404 "$(code -b /tmp/insaff-mgr.jar -X PATCH "$B/api/orders/$other_order/status" \
  -H 'content-type: application/json' -d '{"status":20}')"
check "менеджер: повтор чужого запрещён"         404 "$(code -b /tmp/insaff-mgr.jar -X POST "$B/api/orders/$other_order/repeat" \
  -H 'content-type: application/json' -d "{\"deadline\":\"$today\"}")"
check "директор: чужого для него заказа не бывает" 200 "$(code -b /tmp/insaff-dir.jar "$B/api/orders/$other_order")"

# Список — тот же принцип, только массово: свой заказ виден, чужой — нет.
# Ответ приходит с отступами (пробел после двоеточия), поэтому сначала
# убираем все пробелы — так же, как это уже делает id_of() выше.
mgr_list=$(body -b /tmp/insaff-mgr.jar "$B/api/orders" | tr -d '[:space:]')
if echo "$mgr_list" | grep -q "\"id\":$order," && ! echo "$mgr_list" | grep -q "\"id\":$other_order,"; then
  echo "  ok      список менеджера содержит свой заказ и не содержит чужой"
else
  echo "  ПРОВАЛ  список заказов менеджера видит не то, что должен"
  fail=1
fi
dir_list=$(body -b /tmp/insaff-dir.jar "$B/api/orders" | tr -d '[:space:]')
if echo "$dir_list" | grep -q "\"id\":$order," && echo "$dir_list" | grep -q "\"id\":$other_order,"; then
  echo "  ok      директор видит оба заказа"
else
  echo "  ПРОВАЛ  директору сузило список заказов — это только для менеджера"
  fail=1
fi

# ── Журнал заказа ─────────────────────────────────────────────────────────
# У менеджера в чужом заказе журнала тоже нет — он проверяется требованием
# «сам заказ» тем же requireOwnOrder, что и остальные роуты этого заказа.
check "менеджер: журнал своего заказа открыт"    200 "$(code -b /tmp/insaff-mgr.jar "$B/api/orders/$order/audit")"
check "менеджер: журнал чужого заказа закрыт"    404 "$(code -b /tmp/insaff-mgr.jar "$B/api/orders/$other_order/audit")"
check "финансист: журнал заказа открыт"          200 "$(code -b /tmp/insaff-fin.jar "$B/api/orders/$order/audit")"

# В заказе уже есть расход (внесён финансистом выше) — в журнале менеджера
# его быть не должно: сумма расхода — тот же класс данных, что spent/profit.
mgr_audit=$(body -b /tmp/insaff-mgr.jar "$B/api/orders/$order/audit" | tr -d '[:space:]')
dir_audit=$(body -b /tmp/insaff-dir.jar "$B/api/orders/$order/audit" | tr -d '[:space:]')
if echo "$mgr_audit" | grep -q '"entity":"expense"'; then
  echo "  ПРОВАЛ  менеджер видит запись о расходе в журнале заказа"
  fail=1
else
  echo "  ok      расход в журнале заказа менеджеру не виден"
fi
if echo "$dir_audit" | grep -q '"entity":"expense"'; then
  echo "  ok      директору расход в журнале заказа виден"
else
  echo "  ПРОВАЛ  директор не видит расход в журнале своего же заказа"
  fail=1
fi

# Журнал должен был записать действия, которые смоук совершил выше.
if body -b /tmp/insaff-dir.jar "$B/api/audit" | grep -q '"entity"'; then
  echo "  ok      журнал пишется  — действия смоука попали в audit_log"

# ── Кабинет клиента ─────────────────────────────────────────────────────
# Сессия клиента и сессия сотрудника не пересекаются: у клиента в сессии нет
# ключа `user`, поэтому requireUserSession отбивает его на каждом служебном
# роуте сам. Проверяем обе стороны — и что клиент не войдёт внутрь системы,
# и что сотрудник не войдёт в кабинет.
echo "Кабинет клиента"

# Номер уникален на прогон: один телефон не может открывать кабинет двум
# клиентам, и повторный запуск смоука упирался бы в этот самый индекс.
pphone="9989$(date +%d%H%M%S)"

pclient=$(body -b /tmp/insaff-dir.jar -X POST "$B/api/clients" -H 'content-type: application/json'   -d "{\"name\":\"Smoke Portal\",\"type\":\"person\",\"lang\":\"ru\",\"phone\":\"+$pphone\"}" | id_of)

check "директор: выдал доступ в кабинет" 200 "$(code -b /tmp/insaff-dir.jar -X POST "$B/api/clients/$pclient/portal"   -H 'content-type: application/json' -d '{"password":"smoke-portal"}')"
check "менеджер: доступ выдать не может"  403 "$(code -b /tmp/insaff-mgr.jar -X POST "$B/api/clients/$pclient/portal"   -H 'content-type: application/json' -d '{"password":"smoke-portal"}')"

check "клиент: вход по телефону"          200 "$(code -c /tmp/insaff-portal.jar -X POST "$B/api/portal/login"   -H 'content-type: application/json' -d "{\"phone\":\"$pphone\",\"password\":\"smoke-portal\"}")"
check "клиент: неверный пароль отклонён"  401 "$(code -X POST "$B/api/portal/login"   -H 'content-type: application/json' -d "{\"phone\":\"$pphone\",\"password\":\"nope\"}")"

check "клиент: свои заказы открыты"       200 "$(code -b /tmp/insaff-portal.jar "$B/api/portal/orders")"
check "клиент: свой профиль открыт"       200 "$(code -b /tmp/insaff-portal.jar "$B/api/portal/me")"

check "клиент: общий список заказов закрыт" 401 "$(code -b /tmp/insaff-portal.jar "$B/api/orders")"
check "клиент: клиенты закрыты"             401 "$(code -b /tmp/insaff-portal.jar "$B/api/clients")"
check "клиент: прайс закрыт"                401 "$(code -b /tmp/insaff-portal.jar "$B/api/price")"
check "клиент: сводка закрыта"              401 "$(code -b /tmp/insaff-portal.jar "$B/api/reports/summary")"
check "клиент: финансы заказа закрыты"      401 "$(code -b /tmp/insaff-portal.jar "$B/api/orders/$order/finance")"
check "клиент: чужой заказ не открывается"  404 "$(code -b /tmp/insaff-portal.jar "$B/api/portal/orders/$order")"
check "клиент: чужой чек не скачивается"    404 "$(code -b /tmp/insaff-portal.jar "$B/api/portal/orders/$order/receipt.pdf")"

check "сотрудник: кабинет закрыт"           401 "$(code -b /tmp/insaff-dir.jar "$B/api/portal/me")"
check "гость: кабинет закрыт"               401 "$(code "$B/api/portal/me")"

else
  echo "  ПРОВАЛ  журнал пуст, хотя выше были создания и правки"
  fail=1
fi

rm -f /tmp/insaff-*.jar
if [ $fail -eq 0 ]; then echo "Все проверки прошли"; else echo "Есть провалы"; fi
exit $fail
