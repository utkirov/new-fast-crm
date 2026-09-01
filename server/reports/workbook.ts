import ExcelJS from 'exceljs'
import type { Db } from '../db/types'
import { summaryReport, clientsReport, deviationsReport, managersReport, referralsReport } from './queries'

export type ReportKind = 'summary' | 'clients' | 'deviations' | 'managers' | 'referrals'

const MONEY = '#,##0'
const SHARE = '0.0%'

/** Заголовок таблицы: чёрная плашка, как шапка в интерфейсе. */
function header(sheet: ExcelJS.Worksheet, titles: string[], widths: number[]) {
  sheet.columns = titles.map((_, i) => ({ width: widths[i] ?? 16 }))
  const row = sheet.addRow(titles)
  row.font = { bold: true, color: { argb: 'FFFFFFFF' } }
  row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF16161A' } }
  sheet.views = [{ state: 'frozen', ySplit: row.number }]
}

/**
 * Книга собирается из тех же функций, что и JSON-отчёты: цифры на экране
 * и в выгрузке обязаны совпадать. Суммы кладём числами, а не строками, —
 * иначе директор не сможет сложить колонку прямо в Excel.
 */
export async function buildWorkbook(
  db: Db, report: ReportKind, from: string, to: string,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'INSAFF CRM'

  if (report === 'summary') {
    const s = await summaryReport(db, from, to)
    const sheet = wb.addWorksheet('Сводка')
    sheet.columns = [{ width: 34 }, { width: 20 }]
    sheet.addRow(['Сводка за период', `${from} — ${to}`]).font = { bold: true, size: 14 }
    sheet.addRow([])

    const block = (title: string, pairs: [string, number | null][]) => {
      sheet.addRow([title]).font = { bold: true }
      for (const [label, value] of pairs) {
        const row = sheet.addRow([label, value])
        row.getCell(2).numFmt = MONEY
      }
      sheet.addRow([])
    }

    block('Заказы за период (по дате создания)', [
      ['Заказов', Number(s.orders_count)],
      ['Средний чек', s.avg_order === null ? null : Number(s.avg_order)],
      ['Сумма позиций', Number(s.subtotal)],
      ['Сумма договоров', Number(s.revenue)],
      ['Расходы по этим заказам', Number(s.spent)],
      ['Прибыль', Number(s.profit)],
    ])
    const margin = sheet.addRow(['Маржа', s.margin === null ? null : Number(s.margin)])
    margin.getCell(2).numFmt = SHARE
    sheet.addRow([])

    block('Движение денег за период', [
      ['Поступило', Number(s.paid_in)],
      ['Потрачено', Number(s.spent_out)],
    ])
    block('Состояние на сегодня', [
      ['Дебиторка', Number(s.debt)],
      ['Просроченных заказов', Number(s.overdue_count)],
    ])

    if (s.expenses_by_category.length) {
      sheet.addRow(['Расходы по категориям']).font = { bold: true }
      for (const c of s.expenses_by_category) {
        sheet.addRow([c.name, Number(c.amount)]).getCell(2).numFmt = MONEY
      }
      sheet.addRow([])
    }

    if (s.by_category.length) {
      sheet.addRow(['Выручка по категориям прайса']).font = { bold: true }
      for (const c of s.by_category) {
        sheet.addRow([c.name, Number(c.revenue)]).getCell(2).numFmt = MONEY
      }
      sheet.addRow([])
    }

    if (s.by_status.length) {
      sheet.addRow(['Заказы по статусам']).font = { bold: true }
      for (const st of s.by_status) sheet.addRow([st.name, Number(st.orders_count)])
      sheet.addRow([])
    }

    if (s.top_services.length) {
      sheet.addRow(['Топ услуг по выручке']).font = { bold: true }
      const row = sheet.addRow(['Услуга', 'Выручка', 'Количество', 'Заказов'])
      row.font = { bold: true, color: { argb: 'FF71756F' } }
      for (const t of s.top_services) {
        sheet.addRow([t.name, Number(t.revenue), Number(t.qty), Number(t.orders_count)])
          .getCell(2).numFmt = MONEY
      }
      sheet.addRow([])
    }

    if (s.trend.length) {
      sheet.addRow(['Динамика по дням']).font = { bold: true }
      const row = sheet.addRow(['День', 'Сумма договоров', 'Заказов'])
      row.font = { bold: true, color: { argb: 'FF71756F' } }
      for (const d of s.trend) {
        sheet.addRow([d.day, Number(d.revenue), Number(d.orders_count)]).getCell(2).numFmt = MONEY
      }
    }
  }

  if (report === 'clients') {
    const rows = await clientsReport(db, from, to)
    const sheet = wb.addWorksheet('Клиенты')
    header(sheet,
      ['Клиент', 'Заказов', 'Сумма договоров', 'Оплачено', 'Долг', 'Накоплено', 'Скидка'],
      [38, 10, 18, 16, 16, 18, 10])
    for (const r of rows) {
      const row = sheet.addRow([
        r.name, Number(r.orders_count), Number(r.revenue), Number(r.paid),
        Number(r.debt), Number(r.accumulated), Number(r.discount) / 100,
      ])
      for (const i of [3, 4, 5, 6]) row.getCell(i).numFmt = MONEY
      row.getCell(7).numFmt = SHARE
    }
  }

  if (report === 'managers') {
    const rows = await managersReport(db, from, to)
    const sheet = wb.addWorksheet('Менеджеры')
    header(sheet,
      ['Менеджер', 'Заказов', 'Сумма договоров', 'Расходы', 'Прибыль', 'Долг клиентов', 'Просрочено'],
      [26, 10, 18, 16, 16, 16, 12])
    for (const r of rows) {
      const row = sheet.addRow([
        r.name, Number(r.orders_count), Number(r.revenue), Number(r.spent),
        Number(r.profit), Number(r.debt), Number(r.overdue_count),
      ])
      for (const i of [3, 4, 5, 6]) row.getCell(i).numFmt = MONEY
    }
  }

  if (report === 'referrals') {
    const rows = await referralsReport(db)
    const sheet = wb.addWorksheet('Источники')
    header(sheet, ['Источник', 'Клиентов', 'Накоплено'], [34, 12, 18])
    for (const r of rows) {
      const row = sheet.addRow([r.source ?? 'Источник не указан', Number(r.clients_count), Number(r.accumulated)])
      row.getCell(3).numFmt = MONEY
    }
  }

  if (report === 'deviations') {
    const rows = await deviationsReport(db, from, to)
    const sheet = wb.addWorksheet('Отклонения цен')
    header(sheet,
      ['Заказ', 'Клиент', 'Позиция', 'Ед.', 'Количество', 'Цена прайса', 'Фактическая', 'Отклонение', 'Доля'],
      [16, 30, 34, 8, 12, 15, 15, 16, 10])
    for (const r of rows) {
      const row = sheet.addRow([
        r.number, r.client_name, r.name_snapshot, r.unit,
        Number(r.qty), Number(r.list_price), Number(r.price),
        Number(r.diff_total), r.diff_share === null ? null : Number(r.diff_share),
      ])
      for (const i of [6, 7, 8]) row.getCell(i).numFmt = MONEY
      row.getCell(9).numFmt = SHARE
    }
  }

  return Buffer.from(await wb.xlsx.writeBuffer())
}
