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
  /** Погашено бонусным счётом. Не тайна вроде расхода — клиент сам его тратит. */
  bonusRedeemed: number | string
  due: number | string
}

// Палитра чека — та же, что в интерфейсе: зелёный акцент, оранжево-красный
// только на настоящий долг. Цвет здесь работает, а не украшает: по нему видно,
// где итог и осталось ли что-то платить. Клиент смотрит документ секунд десять,
// и эти два места он должен найти не читая.
const INK = '#16161a'
const INK45 = '#8a8a92'
const RULE = '#dcdcd6'
const SPOT = '#088666'
const SPOT_SOFT = '#e6f2ee'
const FLAG = '#c9431c'
const ZEBRA = '#f7f8f7'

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
    ({ text, bold: true, fontSize: 8, color: SPOT, alignment, margin: [0, 4, 0, 4], fillColor: SPOT_SOFT })

  // Остаток красим, только если он есть: ноль красным пугал бы зря.
  const dueColor = Number(data.due) > 0 ? FLAG : SPOT

  return {
    pageSize: 'A4',
    pageMargins: [40, 40, 40, 40],
    defaultStyle: { font: 'PlexSans', fontSize: 9.5, color: INK, lineHeight: 1.15 },
    content: [
      // Фирменная полоса на срезе листа: единственная краска, которая ничего
      // не сообщает, — зато документ узнаётся раньше, чем прочитан.
      { canvas: [{ type: 'rect', x: 0, y: 0, w: 515, h: 3, color: SPOT }], margin: [0, 0, 0, 14] },
      {
        columns: [
          { text: COMPANY.name, bold: true, fontSize: 15, color: SPOT },
          { text: contacts.join('\n'), alignment: 'right', fontSize: 8, color: INK45 },
        ],
      },
      { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 1, lineColor: RULE }], margin: [0, 10, 0, 14] },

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
            // Чересполосица: на семи позициях глаз теряет строку между
            // названием слева и суммой справа.
            ...data.items.map((it, i) => {
              const fill = i % 2 ? ZEBRA : undefined
              return [
                { text: String(i + 1), color: INK45, fillColor: fill },
                { text: it.name, fillColor: fill },
                { text: it.unit, color: INK45, fillColor: fill },
                { text: qty(it.qty), alignment: 'right', fillColor: fill },
                { text: money(it.price), alignment: 'right', fillColor: fill },
                { text: money(it.sum), alignment: 'right', bold: true, fillColor: fill },
              ]
            }),
          ],
        },
        layout: {
          hLineWidth: (i: number, node: any) => (i === 1 || i === node.table.body.length ? 1 : 0),
          vLineWidth: () => 0,
          hLineColor: (i: number) => (i === 1 ? SPOT : RULE),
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
                [{ text: `${t.discount} ${data.discountPercent}%`, color: INK45 }, { text: `−${money(Number(data.subtotal) - Number(data.total))} ${t.currency}`, alignment: 'right', color: SPOT }],
                [
                  { text: t.total, bold: true, color: SPOT, fillColor: SPOT_SOFT, margin: [6, 3, 0, 3] },
                  { text: `${money(data.total)} ${t.currency}`, alignment: 'right', bold: true, color: SPOT, fillColor: SPOT_SOFT, margin: [0, 3, 6, 3] },
                ],
                [{ text: t.paid, color: INK45 }, { text: `${money(data.paid)} ${t.currency}`, alignment: 'right' }],
                // Строка появляется, только если бонус действительно списан:
                // ноль здесь не ошибка большинства заказов, показывать нечего.
                ...(Number(data.bonusRedeemed) > 0
                  ? [[
                      { text: t.bonusRedeemed, color: INK45 },
                      { text: `−${money(data.bonusRedeemed)} ${t.currency}`, alignment: 'right', color: SPOT },
                    ]]
                  : []),
                [
                  { text: t.due, bold: true, color: dueColor },
                  { text: `${money(data.due)} ${t.currency}`, alignment: 'right', bold: true, color: dueColor },
                ],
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

      { text: t.thanks, fontSize: 9, color: SPOT, margin: [0, 22, 0, 0] },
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
