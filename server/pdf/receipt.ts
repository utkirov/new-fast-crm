import pdfmake from 'pdfmake'
import { COMPANY } from './company'
import { T, type Lang } from './i18n'

export const FONT_FILES = ['IBMPlexSans-Regular.woff', 'IBMPlexSans-SemiBold.woff'] as const

export interface ReceiptItem {
  name: string
  unit: string
  qty: number | string
  price: number | string
  sum: number | string
}

/**
 * Всё, что попадает в чек. Расходов, себестоимости, прибыли и маржи здесь нет
 * и быть не может: документ собирается на сервере из этой структуры,
 * а в ней таких полей просто не существует.
 */
export interface ReceiptData {
  number: string
  date: string | Date
  deadline: string | Date
  clientName: string
  clientPhone?: string | null
  lang: Lang
  items: ReceiptItem[]
  subtotal: number | string
  discountPercent: number
  total: number | string
  paid: number | string
  due: number | string
}

const INK = '#16161a'
const INK45 = '#8a8a92'
const RULE = '#dcdcd6'

/** Разряды разделяем обычным пробелом: неразрывный есть не в каждом шрифте. */
const money = (v: number | string) =>
  String(Math.round(Number(v))).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')

const qty = (v: number | string) => String(Number(v)).replace('.', ',')

const ymd = (v: string | Date) =>
  (v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10))
    .split('-').reverse().join('.')

export function receiptDoc(data: ReceiptData) {
  const t = T[data.lang]
  const contacts = [COMPANY.address || COMPANY.city, COMPANY.phone, COMPANY.email].filter(Boolean)

  const head = (text: string, alignment: 'left' | 'right' = 'left') =>
    ({ text, bold: true, fontSize: 8, color: INK45, alignment, margin: [0, 4, 0, 4] })

  return {
    pageSize: 'A4',
    pageMargins: [40, 40, 40, 40],
    defaultStyle: { font: 'PlexSans', fontSize: 9.5, color: INK, lineHeight: 1.15 },
    content: [
      {
        columns: [
          { text: COMPANY.name, bold: true, fontSize: 15 },
          { text: contacts.join('\n'), alignment: 'right', fontSize: 8, color: INK45 },
        ],
      },
      { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 1, lineColor: INK }], margin: [0, 10, 0, 14] },

      {
        columns: [
          { text: `${t.receipt} ${t.row} ${data.number}`, bold: true, fontSize: 13 },
          { text: `${t.date}: ${ymd(data.date)}`, alignment: 'right', fontSize: 9.5 },
        ],
        margin: [0, 0, 0, 12],
      },

      {
        table: {
          widths: ['auto', '*'],
          body: [
            [{ text: `${t.client}:`, color: INK45 }, { text: data.clientName, bold: true }],
            ...(data.clientPhone ? [[{ text: `${t.phone}:`, color: INK45 }, { text: data.clientPhone }]] : []),
            [{ text: `${t.deadline}:`, color: INK45 }, { text: ymd(data.deadline), bold: true }],
          ],
        },
        layout: 'noBorders',
        margin: [0, 0, 0, 16],
      },

      {
        table: {
          headerRows: 1,
          widths: [18, '*', 32, 44, 62, 72],
          body: [
            [head(t.row), head(t.name), head(t.unit), head(t.qty, 'right'), head(t.price, 'right'), head(t.sum, 'right')],
            // Порядок позиций задан запросом (sort, id) и не меняется между скачиваниями.
            ...data.items.map((it, i) => [
              { text: String(i + 1), color: INK45 },
              { text: it.name },
              { text: it.unit, color: INK45 },
              { text: qty(it.qty), alignment: 'right' },
              { text: money(it.price), alignment: 'right' },
              { text: money(it.sum), alignment: 'right' },
            ]),
          ],
        },
        layout: {
          hLineWidth: (i: number, node: any) => (i === 0 || i === 1 || i === node.table.body.length ? 1 : 0.5),
          vLineWidth: () => 0,
          hLineColor: (i: number) => (i === 1 ? INK : RULE),
          paddingTop: () => 5,
          paddingBottom: () => 5,
          paddingLeft: (i: number) => (i === 0 ? 0 : 6),
          paddingRight: (i: number, node: any) => (i === node.table.widths.length - 1 ? 0 : 6),
        },
        margin: [0, 0, 0, 14],
      },

      {
        columns: [
          { text: '', width: '*' },
          {
            width: 250,
            table: {
              widths: ['*', 'auto'],
              body: [
                [{ text: t.subtotal, color: INK45 }, { text: `${money(data.subtotal)} ${t.currency}`, alignment: 'right' }],
                [{ text: `${t.discount} ${data.discountPercent}%`, color: INK45 }, { text: `−${money(Number(data.subtotal) - Number(data.total))} ${t.currency}`, alignment: 'right' }],
                [{ text: t.total, bold: true }, { text: `${money(data.total)} ${t.currency}`, alignment: 'right', bold: true }],
                [{ text: t.paid, color: INK45 }, { text: `${money(data.paid)} ${t.currency}`, alignment: 'right' }],
                [{ text: t.due, bold: true }, { text: `${money(data.due)} ${t.currency}`, alignment: 'right', bold: true }],
              ],
            },
            layout: {
              hLineWidth: (i: number, node: any) => (i === 2 || i === node.table.body.length ? 1 : 0),
              vLineWidth: () => 0,
              hLineColor: () => RULE,
              paddingTop: () => 4,
              paddingBottom: () => 4,
              paddingLeft: () => 0,
              paddingRight: () => 0,
            },
          },
        ],
      },

      { text: t.thanks, fontSize: 9, color: INK45, margin: [0, 22, 0, 0] },
    ],
  }
}

let fontsReady = false

function registerFonts(fonts: Record<string, Uint8Array>) {
  if (fontsReady) return
  // Начертания кладём в виртуальную ФС pdfmake: буфер напрямую он не принимает,
  // дескриптор шрифта — только имя файла. В @types/pdfmake virtualfs не описан.
  const vfs = (pdfmake as any).virtualfs
  for (const [name, data] of Object.entries(fonts)) {
    vfs.writeFileSync(name, Buffer.from(data))
  }
  pdfmake.addFonts({
    PlexSans: { normal: FONT_FILES[0], bold: FONT_FILES[1] },
  })
  // Документ собирается только из встроенных начертаний: ни сеть, ни диск не нужны.
  pdfmake.setUrlAccessPolicy(() => false)
  pdfmake.setLocalAccessPolicy(() => false)
  fontsReady = true
}

export async function buildReceipt(
  data: ReceiptData,
  fonts: Record<string, Uint8Array>,
): Promise<Buffer> {
  registerFonts(fonts)
  return await pdfmake.createPdf(receiptDoc(data) as any).getBuffer()
}
