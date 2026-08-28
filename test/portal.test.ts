import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { freshDb, one, rows, newClient } from './helpers'

/**
 * Кабинет клиента: логин — цифры телефона.
 *
 * Проверяется то, что живёт в базе и работает независимо от кода: как из
 * маски получаются цифры и кому запрещено делить один номер на двоих.
 * Границу прав по HTTP держит scripts/smoke.sh.
 */
describe('Кабинет клиента: телефон как логин', () => {
  let ctx: Awaited<ReturnType<typeof freshDb>>
  const db = () => ctx.db

  beforeAll(async () => { ctx = await freshDb() })
  afterAll(async () => { await ctx.close() })

  it('маска телефона превращается в цифры, и они едут за самим телефоном', async () => {
    const id = await newClient(db(), { name: 'Маска', phone: '+998 90 123-45-67' })
    expect((await one(db(), 'select phone_digits d from clients where id = $1', [id])).d)
      .toBe('998901234567')

    await db().query('update clients set phone = $2 where id = $1', [id, '+998 (91) 000 11 22'])
    expect((await one(db(), 'select phone_digits d from clients where id = $1', [id])).d)
      .toBe('998910001122')
  })

  it('без телефона цифр нет, и такой клиент под индекс доступа не попадает', async () => {
    const id = await newClient(db(), { name: 'Без связи', phone: null })
    expect((await one(db(), 'select phone_digits d from clients where id = $1', [id])).d).toBe('')
    // Пароль поставить формально можно, но войти нечем: индекс пустые номера
    // не сторожит, и два таких клиента не мешают друг другу.
    await db().query("update clients set password_hash = 'x' where id = $1", [id])
    const other = await newClient(db(), { name: 'Тоже без связи', phone: null })
    await expect(
      db().query("update clients set password_hash = 'y' where id = $1", [other]),
    ).resolves.toBeTruthy()
  })

  it('один номер не открывает кабинет двум клиентам', async () => {
    const a = await newClient(db(), { name: 'Первый', phone: '+998 93 777-00-11' })
    const b = await newClient(db(), { name: 'Второй', phone: '+998 93 777-00-11' })

    // Пока доступа нет — совпадение номеров никого не смущает.
    expect(await rows(db(), 'select id from clients where phone_digits = $1', ['998937770011']))
      .toHaveLength(2)

    await db().query("update clients set password_hash = 'a' where id = $1", [a])
    await expect(
      db().query("update clients set password_hash = 'b' where id = $1", [b]),
    ).rejects.toThrow(/clients_portal_login/)
  })
})
