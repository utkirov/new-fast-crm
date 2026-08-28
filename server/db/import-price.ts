import ExcelJS from 'exceljs'
import type { PGlite } from '@electric-sql/pglite'

/**
 * Загрузка прайса подрядчика из Excel.
 *
 * Файл устроен так: лист — семейство продукции, внутри листа блоки, каждый
 * начинается строкой шапки со словом «№». Блок — это одна позиция и её сетка
 * тиражей: колонка 4 — количество, колонка 5 — цена за единицу.
 *
 * Цена в файле — закупочная: печатает подрядчик, мы перепродаём. Поэтому она
 * ложится в cost, а в price идёт она же с наценкой.
 */

/** Наценка на закупочную цену подрядчика: продаём в полтора раза дороже. */
export const MARKUP = 1.5

export interface ParsedTier { qty: number, cost: number }
export interface ParsedItem { name: string, tiers: ParsedTier[] }
export interface ParsedGroup { name: string, items: ParsedItem[] }

export interface ImportReport {
  groups: number
  items: number
  tiers: number
  /** Позиции без единой цены — заведены, но выключены. */
  unpriced: string[]
  /** Странности исходного файла: не чиним молча, показываем. */
  warnings: string[]
}

/** Значение ячейки строкой: формулы, ссылки и форматированный текст — к одному виду. */
function cell(c: ExcelJS.Cell | undefined): string {
  let v: unknown = c?.value
  if (v && typeof v === 'object') {
    const o = v as Record<string, any>
    v = o.result ?? o.text ?? o.richText?.map((r: any) => r.text).join('') ?? ''
  }
  return v === null || v === undefined ? '' : String(v).trim()
}

function number(s: string): number | null {
  if (!s) return null
  const n = Number(s.replace(/\s/g, '').replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

/**
 * Название приходит двуязычным: русская строка, перенос, узбекская
 * транслитерация. В прайсе нужна первая — интерфейс русский, а язык
 * переключается только в чеке.
 */
const title = (raw: string) => raw.split('\n')[0]!.trim().replace(/\s+/g, ' ')

export async function parseCatalog(file: string): Promise<ParsedGroup[]> {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.readFile(file)

  const groups: ParsedGroup[] = []
  for (const ws of wb.worksheets) {
    const group: ParsedGroup = { name: ws.name.trim().replace(/\s+/g, ' '), items: [] }
    let current: ParsedItem | null = null
    let raw = ''

    ws.eachRow({ includeEmpty: false }, (row) => {
      const no = cell(row.getCell(1))
      // Шапка блока: следующая позиция начинается заново, даже если названа так же.
      if (no === '№') { current = null; return }
      if (!/^\d+$/.test(no)) return

      const qty = number(cell(row.getCell(4)))
      const cost = number(cell(row.getCell(5)))
      if (qty === null || qty <= 0 || cost === null) return

      const name = cell(row.getCell(2))
      if (!current || (name && name !== raw)) {
        raw = name
        current = { name: title(name), tiers: [] }
        group.items.push(current)
      }
      current.tiers.push({ qty, cost: Math.round(cost) })
    })

    if (group.items.length) groups.push(group)
  }
  return groups
}

export async function importCatalog(
  db: PGlite,
  groups: ParsedGroup[],
  markup = MARKUP,
): Promise<ImportReport> {
  const report: ImportReport = { groups: 0, items: 0, tiers: 0, unpriced: [], warnings: [] }

  await db.transaction(async (tx) => {
    for (const [sort, group] of groups.entries()) {
      const g = await tx.query<{ id: number }>(
        `insert into price_groups (name, sort) values ($1, $2)
         on conflict (name) do update set sort = excluded.sort
         returning id`,
        [group.name, sort],
      )
      const groupId = g.rows[0]!.id
      report.groups++

      const seen = new Set<string>()
      for (const item of group.items) {
        if (seen.has(item.name)) {
          report.warnings.push(`«${group.name}»: позиция «${item.name}» встречается дважды — вторая перезаписала первую`)
        }
        seen.add(item.name)

        const tiers = [...item.tiers].sort((a, b) => a.qty - b.qty)
        // Тираж без своей цены не бывает, а вот одинаковые количества в файле
        // попадаются: unique (price_item_id, min_qty) их не примет.
        const byQty = new Map(tiers.map(t => [t.qty, t]))

        const rising = tiers.some((t, i) => i > 0 && t.cost > tiers[i - 1]!.cost)
        if (rising) {
          report.warnings.push(`«${group.name}» → «${item.name}»: цена растёт с тиражом — проверьте файл`)
        }

        // Розница — цена самого малого тиража: она подставится, когда
        // количество меньше первой ступени сетки.
        const base = tiers[0]!.cost
        const priced = tiers.some(t => t.cost > 0)
        if (!priced) report.unpriced.push(`${group.name} → ${item.name}`)

        const found = await tx.query<{ id: number }>(
          `select id from price_items where name = $1 and group_id is not distinct from $2`,
          [item.name, groupId],
        )

        let itemId: number
        if (found.rows.length) {
          itemId = found.rows[0]!.id
          await tx.query(
            `update price_items set unit = $2, cost = $3, price = $4, group_id = $5, active = $6 where id = $1`,
            [itemId, 'шт', base, Math.round(base * markup), groupId, priced],
          )
        } else {
          const ins = await tx.query<{ id: number }>(
            `insert into price_items (name, unit, cost, price, group_id, active)
             values ($1, $2, $3, $4, $5, $6) returning id`,
            [item.name, 'шт', base, Math.round(base * markup), groupId, priced],
          )
          itemId = ins.rows[0]!.id
        }
        report.items++

        // Сетку переписываем целиком: файл — источник правды, а частичное
        // обновление оставило бы тиражи, которых в новом прайсе уже нет.
        await tx.query(`delete from price_tiers where price_item_id = $1`, [itemId])
        for (const t of byQty.values()) {
          await tx.query(
            `insert into price_tiers (price_item_id, min_qty, cost, price) values ($1, $2, $3, $4)`,
            [itemId, t.qty, t.cost, Math.round(t.cost * markup)],
          )
          report.tiers++
        }
      }
    }
  })

  return report
}
