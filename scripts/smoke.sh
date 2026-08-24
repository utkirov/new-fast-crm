#!/usr/bin/env bash
# Сценарий 3 Фазы 0: права проверяются сервером, а не интерфейсом.
# Запускать при поднятом `pnpm run dev`:  pnpm run test:smoke
set -u
B="${1:-http://127.0.0.1:3000}"
fail=0

code () { curl -s --noproxy '*' -o /dev/null -w '%{http_code}' "$@"; }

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

rm -f /tmp/insaff-*.jar
if [ $fail -eq 0 ]; then echo "Все проверки прошли"; else echo "Есть провалы"; fi
exit $fail
