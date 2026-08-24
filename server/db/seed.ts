import { hash } from '@node-rs/argon2'
import type { PGlite } from '@electric-sql/pglite'

/**
 * Справочники и демо-данные. Идемпотентно: повторный запуск ничего не дублирует.
 */
export async function seed(db: PGlite) {
  await db.exec(`
    insert into order_statuses (code, name, milestone, is_final) values
      (10,'Новый',      1, false),
      (20,'В работе',   2, false),
      (30,'Готов',      3, false),
      (40,'Выдан',      4, true)
    on conflict (code) do nothing;

    insert into expense_categories (code, name, sort) values
      ('paper','Бумага',1), ('ink','Краска / тонер',2), ('material','Материалы',3),
      ('outsource','Аутсорс',4), ('delivery','Доставка',5), ('other','Прочее',6)
    on conflict (code) do nothing;

    -- Действующий уровень один: 1% всем, без порога накопления.
    insert into discount_tiers (min_amount, percent) values (0, 1)
    on conflict (min_amount) do nothing;
  `)

  const users = [
    { login: 'director', name: 'Демо-директор',  role: 'director' },
    { login: 'finance',  name: 'Демо-финансист', role: 'finance'  },
    { login: 'manager',  name: 'Демо-менеджер',  role: 'manager'  },
  ]
  for (const u of users) {
    const pw = await hash(u.login)
    await db.query(
      `insert into users (login, password_hash, name, role) values ($1,$2,$3,$4)
       on conflict (login) do nothing`,
      [u.login, pw, u.name, u.role],
    )
  }

  const price = [
    ['Визитки 90×50, 4+4',        'шт',  500],
    ['Листовка A5, 4+4',          'шт',  900],
    ['Буклет A4 два фальца, 4+4', 'шт', 2600],
    ['Каталог A4, 16 полос',      'шт', 18000],
    ['Блокнот A5, 50 листов',     'шт', 12000],
    ['Широкоформат, баннер',      'м²', 87500],
    ['Наклейка круглая 50 мм',    'шт',  700],
    ['Папка A4 с карманом',       'шт',  9500],
    ['Тиснение фольгой',          'шт',  1500],
    ['Переплёт на пружину',       'шт',  4000],
  ] as const
  for (const [name, unit, p] of price) {
    await db.query(
      `insert into price_items (name, unit, price) select $1,$2,$3
       where not exists (select 1 from price_items where name = $1)`,
      [name, unit, p],
    )
  }
}
