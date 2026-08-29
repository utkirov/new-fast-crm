import { hash } from '@node-rs/argon2'
import type { Db } from './types'

/**
 * Справочники: статусы, категории расходов, уровень скидки.
 *
 * Без них приложение не работает вовсе, и ничего секретного в них нет —
 * такие данные нужны любой установке, включая боевую. Идемпотентно.
 */
export async function seedReference(db: Db) {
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

    -- Мгновенной скидки больше нет: 1% копится бонусом (миграция 0010),
    -- а не уменьшает сумму заказа при создании. Уровень остаётся нулевым —
    -- механизм скидок в базе жив на случай, если пороги понадобятся снова.
    insert into discount_tiers (min_amount, percent) values (0, 0)
    on conflict (min_amount) do nothing;
  `)
}

/**
 * Демо-данные: три учётки с паролем, равным логину, показательный прайс
 * и клиенты. Только для разработки.
 *
 * В боевую базу они не попадают никогда: учётка director с паролем
 * «director» в базе, смотрящей в интернет, — это открытая дверь.
 * Первого настоящего директора заводит `pnpm run db:admin`.
 */
export async function seedDemo(db: Db) {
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

  const groups = ['Полиграфия', 'Широкоформат', 'Постпечать'] as const
  for (const [i, name] of groups.entries()) {
    await db.query(
      `insert into price_groups (name, sort) select $1,$2
       where not exists (select 1 from price_groups where name = $1)`,
      [name, i],
    )
  }

  // Тиражи: чем больше заказ, тем дешевле единица. Пусто — идёт розница.
  const price = [
    ['Визитки 90×50, 4+4',        'шт',   500, 'Полиграфия',   [[100, 500], [500, 420], [1000, 360]]],
    ['Листовка A5, 4+4',          'шт',   900, 'Полиграфия',   [[100, 900], [1000, 700]]],
    ['Буклет A4 два фальца, 4+4', 'шт',  2600, 'Полиграфия',   []],
    ['Каталог A4, 16 полос',      'шт', 18000, 'Полиграфия',   [[50, 18000], [200, 15500]]],
    ['Блокнот A5, 50 листов',     'шт', 12000, 'Полиграфия',   []],
    ['Широкоформат, баннер',      'м²', 87500, 'Широкоформат', [[10, 87500], [50, 79000]]],
    ['Наклейка круглая 50 мм',    'шт',   700, 'Широкоформат', []],
    ['Папка A4 с карманом',       'шт',  9500, 'Полиграфия',   []],
    ['Тиснение фольгой',          'шт',  1500, 'Постпечать',   []],
    ['Переплёт на пружину',       'шт',  4000, 'Постпечать',   []],
  ] as const

  for (const [name, unit, p, group, tiers] of price) {
    await db.query(
      `insert into price_items (name, unit, price, group_id)
       select $1,$2,$3,(select id from price_groups where name = $4)
       where not exists (select 1 from price_items where name = $1)`,
      [name, unit, p, group],
    )
    for (const [minQty, tierPrice] of tiers) {
      await db.query(
        `insert into price_tiers (price_item_id, min_qty, price)
         select i.id, $2, $3 from price_items i where i.name = $1
           and not exists (select 1 from price_tiers t
                            where t.price_item_id = i.id and t.min_qty = $2)`,
        [name, minQty, tierPrice],
      )
    }
  }
}

/** Всё сразу: справочники и демо. Так заводится база разработки и тестов. */
export async function seed(db: Db) {
  await seedReference(db)
  await seedDemo(db)
}
