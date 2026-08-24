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
today=$(date +%Y-%m-%d)
client=$(body -b /tmp/insaff-dir.jar -X POST "$B/api/clients" \
  -H 'content-type: application/json' \
  -d '{"name":"Смоук-клиент","type":"legal","lang":"ru"}' | id_of)
order=$(body -b /tmp/insaff-dir.jar -X POST "$B/api/orders" \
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
  -H 'content-type: application/json' -d '{"name":"Тест","unit":"шт","price":1}')"
check "менеджер: индивидуальная скидка закрыта" 403 "$(code -b /tmp/insaff-mgr.jar -X PATCH "$B/api/clients/$client" \
  -H 'content-type: application/json' \
  -d '{"name":"Смоук-клиент","type":"legal","lang":"ru","manual_discount":50}')"

check "менеджер: шаг вперёд разрешён" 200 "$(code -b /tmp/insaff-mgr.jar -X PATCH "$B/api/orders/$order/status" \
  -H 'content-type: application/json' -d '{"status":20}')"
check "менеджер: шаг назад запрещён"  403 "$(code -b /tmp/insaff-mgr.jar -X PATCH "$B/api/orders/$order/status" \
  -H 'content-type: application/json' -d '{"status":10}')"
check "директор: шаг назад разрешён"  200 "$(code -b /tmp/insaff-dir.jar -X PATCH "$B/api/orders/$order/status" \
  -H 'content-type: application/json' -d '{"status":10}')"
check "через ступень нельзя никому"   400 "$(code -b /tmp/insaff-dir.jar -X PATCH "$B/api/orders/$order/status" \
  -H 'content-type: application/json' -d '{"status":40}')"

rm -f /tmp/insaff-*.jar
if [ $fail -eq 0 ]; then echo "Все проверки прошли"; else echo "Есть провалы"; fi
exit $fail
