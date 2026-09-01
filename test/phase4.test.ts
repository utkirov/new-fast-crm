import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { freshDb, one, newClient, newOrder, priceId } from './helpers'
import { orderCreatedMessage, paymentMessage, dailyMessage } from '../server/notify/messages'
import { escapeHtml } from '../server/utils/telegram'
import { money } from '../shared/format'

describe('Фаза 4: тексты уведомлений', () => {
  let ctx: Awaited<ReturnType<typeof freshDb>>
  const db = () => ctx.db
  beforeAll(async () => { ctx = await freshDb() })
  afterAll(async () => { await ctx.close() })

  const tomorrow = async () => String((await one(db(), 'select (app_today() + 1)::text d')).d)

  it('уведомление о заказе несёт номер, клиента и сумму договора', async () => {
    const client = await newClient(db(), { name: 'ООО «Ромашка»' })
    const cards = await priceId(db(), 'Визитки 90×50, 4+4')
    const { id, number } = await newOrder(db(), client, await tomorrow(), [
      { priceItemId: cards, qty: 1000, price: null },
    ])

    const total = Number((await one(db(), 'select total from order_finance where id = $1', [id])).total)
    const text = (await orderCreatedMessage(db(), id))!
    expect(text).toContain(number)
    expect(text).toContain('ООО «Ромашка»')
    // Сравниваем через money(): Intl разделяет разряды неразрывным пробелом,
    // и литерал с обычным пробелом здесь не совпал бы.
    expect(text).toContain(money(total))
    expect(text).toContain('Позиций: 1')
  })

  it('расходы и прибыль в уведомление не попадают', async () => {
    const client = await newClient(db(), { name: 'ООО «Секрет»' })
    const cards = await priceId(db(), 'Визитки 90×50, 4+4')
    const { id } = await newOrder(db(), client, await tomorrow(), [
      { priceItemId: cards, qty: 1000, price: null },
    ])
    await db().query(
      "insert into expenses (order_id, category, amount) values ($1,'paper',313131)", [id])

    const text = (await orderCreatedMessage(db(), id))!
    expect(text).not.toContain('313 131')
    expect(text.toLowerCase()).not.toContain('расход')
    expect(text.toLowerCase()).not.toContain('прибыль')
    expect(text.toLowerCase()).not.toContain('маржа')
  })

  it('уведомление об оплате показывает остаток, а при полной оплате — что заказ закрыт', async () => {
    const client = await newClient(db(), { name: 'ООО «Платёж»' })
    const cards = await priceId(db(), 'Визитки 90×50, 4+4')
    const { id } = await newOrder(db(), client, await tomorrow(), [
      { priceItemId: cards, qty: 1000, price: null },
    ])
    const total = Number((await one(db(), 'select total from order_finance where id = $1', [id])).total)

    const part = Number((await one(db(),
      "insert into payments (order_id, amount, kind, method) values ($1,200000,'prepay','cash') returning id",
      [id])).id)
    const first = (await paymentMessage(db(), part))!
    expect(first).toContain(money(200_000))
    expect(first).toContain('аванс, наличные')
    expect(first).toContain(`Остаток к оплате: ${money(total - 200_000)}`)

    const rest = Number((await one(db(),
      "insert into payments (order_id, amount, kind, method) values ($1,$2,'postpay','card') returning id",
      [id, total - 200_000])).id)
    const second = (await paymentMessage(db(), rest))!
    expect(second).toContain('Заказ оплачен полностью.')
    expect(second).not.toContain('Остаток')
  })

  it('сводка молчит, когда сроков и просрочек нет', async () => {
    const quiet = await freshDb()
    expect(await dailyMessage(quiet.db)).toBeNull()
    await quiet.close()
  })

  it('сводка собирает завтрашние сроки и просрочку', async () => {
    const fresh = await freshDb()
    const client = await newClient(fresh.db, { name: 'ООО «Срочный»' })
    const cards = await priceId(fresh.db, 'Визитки 90×50, 4+4')

    const soon = await newOrder(fresh.db, client,
      String((await one(fresh.db, 'select (app_today() + 1)::text d')).d),
      [{ priceItemId: cards, qty: 100, price: null }])
    const late = await newOrder(fresh.db, client,
      String((await one(fresh.db, 'select (app_today() - 3)::text d')).d),
      [{ priceItemId: cards, qty: 100, price: null }])
    await fresh.db.query('update orders set status = 20 where id = $1', [late.id])

    const text = (await dailyMessage(fresh.db))!
    expect(text).toContain('Завтра сдаём — 1')
    expect(text).toContain(soon.number)
    expect(text).toContain('Просрочено — 1')
    expect(text).toContain(late.number)
    expect(text).toContain('(3 дн.)')
    expect(text).toContain('в работе')

    // Выданный заказ из просрочки уходит, даже если срок в прошлом.
    for (const s of [30, 40]) {
      await fresh.db.query('update orders set status = $2 where id = $1', [late.id, s])
    }
    expect((await dailyMessage(fresh.db))!).not.toContain('Просрочено')
    await fresh.close()
  })

  it('сводка собирает дни рождения на неделю вперёд', async () => {
    const fresh = await freshDb()
    const soon = await newClient(fresh.db, { name: 'ООО «Скоро»' })
    const far = await newClient(fresh.db, { name: 'ООО «Далеко»', phone: '+998901234567' })
    const today = await newClient(fresh.db, { name: 'ООО «Сегодня»' })

    // Смещения от app_today() — тест не зависит от того, в каком месяце
    // реально запускается: через 3 дня входит в окно, через 10 — нет.
    await fresh.db.query("update clients set birthday = app_today() + 3 where id = $1", [soon])
    await fresh.db.query("update clients set birthday = app_today() + 10 where id = $1", [far])
    await fresh.db.query("update clients set birthday = app_today() where id = $1", [today])

    const text = (await dailyMessage(fresh.db))!
    expect(text).toContain('Дни рождения — 2')
    expect(text).toContain('ООО «Скоро»')
    expect(text).toContain('ООО «Сегодня»')
    expect(text).not.toContain('ООО «Далеко»')
    await fresh.close()
  })

  it('день рождения 29 февраля не роняет сводку в невисокосный год', async () => {
    const fresh = await freshDb()
    const client = await newClient(fresh.db, { name: 'ООО «Високос»' })
    await fresh.db.query("update clients set birthday = '1996-02-29' where id = $1", [client])

    // Не важно, что покажет сводка — важно, что она вообще досчиталась
    // до конца, а не упала на make_date(невисокосный_год, 2, 29).
    await expect(dailyMessage(fresh.db)).resolves.toBeDefined()
    await fresh.close()
  })

  it('имя клиента экранируется: разметку сообщения сломать нельзя', async () => {
    const fresh = await freshDb()
    const client = await newClient(fresh.db, { name: 'ООО <b>Хитрый</b> & Ко' })
    const cards = await priceId(fresh.db, 'Визитки 90×50, 4+4')
    const { id } = await newOrder(fresh.db, client,
      String((await one(fresh.db, 'select (app_today() + 1)::text d')).d),
      [{ priceItemId: cards, qty: 10, price: null }])

    const text = (await orderCreatedMessage(fresh.db, id))!
    expect(text).toContain('ООО &lt;b&gt;Хитрый&lt;/b&gt; &amp; Ко')
    expect(text).not.toContain('<b>Хитрый')
    await fresh.close()
  })

  it('escapeHtml трогает только три символа разметки', () => {
    expect(escapeHtml('a < b & c > d')).toBe('a &lt; b &amp; c &gt; d')
    expect(escapeHtml('ООО «Ромашка» — 1 000 сум')).toBe('ООО «Ромашка» — 1 000 сум')
  })
})
