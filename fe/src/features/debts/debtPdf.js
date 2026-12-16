import pdfMake from 'pdfmake/build/pdfmake.js'
import pdfFonts from 'pdfmake/build/vfs_fonts.js'
import { formatDate, nowVietnamLocalInput } from '../../shared/format.js'

pdfMake.addVirtualFileSystem(pdfFonts)

const headings = ['Ngày lấy', 'Loại nợ', 'Người lấy', 'Sản phẩm / ghi chú', 'Số tiền']
const integerFormat = new Intl.NumberFormat('en-US')

function clean(value) {
  return String(value ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFD]/g, '').trim()
}

function minorUnits(amount) {
  // The IPC adapter returns exact decimal strings with two fractional digits.
  const match = /^(-?)(\d+)\.(\d{2})$/.exec(amount)
  if (!match) throw new Error('Số tiền trong danh sách nợ không hợp lệ.')
  return BigInt(`${match[1]}${match[2]}${match[3]}`)
}

function money(amount) {
  const absolute = amount < 0n ? -amount : amount
  const fraction = absolute % 100n
  return `${amount < 0n ? '-' : ''}${integerFormat.format(absolute / 100n)}${fraction ? `.${String(fraction).padStart(2, '0')}` : ''} đ`
}

function debtRow(debt) {
  const date = /^\d{4}-\d{2}-\d{2}/.exec(debt.occurredAt)?.[0]
  return [
    date ? formatDate(`${date}T00:00:00+07:00`) : '-',
    debt.debtType === 'COMPANY' ? 'Xưởng' : 'Cá nhân',
    clean(debt.pickerName) || '-',
    clean(debt.productNote) || '-',
    { text: money(minorUnits(debt.amount)), alignment: 'right' },
  ]
}

function fitsOnPage({ productNote }) {
  const note = clean(productNote)
  return note.length <= 800 && note.split('\n').length <= 25
}

export function buildDebtPdf({ debts, customer, paid = false, printedAt = new Date() }) {
  const groups = new Map()
  for (const debt of debts) {
    const key = debt.customerId
    if (!groups.has(key)) {
      groups.set(key, {
        name: customer?.name ?? debt.customerName,
        parentName: customer?.parentName ?? debt.parentName,
        debts: [],
        total: 0n,
      })
    }
    const group = groups.get(key)
    group.debts.push(debt)
    group.total += minorUnits(debt.amount)
  }
  const sorted = [...groups.values()].sort((left, right) =>
    left.name.localeCompare(right.name, 'vi') || clean(left.parentName).localeCompare(clean(right.parentName), 'vi'),
  )
  const total = sorted.reduce((sum, group) => sum + group.total, 0n)
  const balanceLabel = paid ? 'Tổng đã trả' : 'Tổng còn nợ'
  const title = customer ? (paid ? 'Chi tiết công nợ đã trả' : 'Chi tiết công nợ') : 'Danh sách công nợ theo khách hàng'

  return {
    info: { title },
    pageSize: 'A4',
    pageMargins: [34, 34, 34, 38],
    defaultStyle: { fontSize: 10, color: '#0f172a' },
    footer: (page, pages) => ({ text: `Trang ${page}/${pages}`, alignment: 'center', margin: [0, 10, 0, 0] }),
    content: [
      { text: title, fontSize: 20, bold: true },
      { text: `Ngày lập: ${formatDate(printedAt)}`, margin: [0, 4, 0, 12] },
      ...(customer ? [{ text: `Khách hàng: ${clean(customer.name)}${customer.parentName ? ` · ${clean(customer.parentName)}` : ''}`, bold: true }] : []),
      { text: `${balanceLabel}: ${money(total)}`, fontSize: 13, bold: true, margin: [0, 4, 0, 12] },
      ...sorted.map((group) => {
        // Very long notes may need to span pages to keep all of the text.
        const keepRowsTogether = group.debts.every(fitsOnPage)
        const label = group.parentName
          ? `${clean(group.name)} · ${clean(group.parentName)}`
          : clean(group.name)
        return {
          margin: [0, 0, 0, 14],
          layout: 'lightHorizontalLines',
          table: {
            headerRows: customer ? 1 : 2,
            keepWithHeaderRows: keepRowsTogether ? 1 : 0,
            dontBreakRows: keepRowsTogether,
            widths: [58, 58, 85, '*', 88],
            body: [
              ...(customer ? [] : [[
                { text: `${label} (${money(group.total)})`, colSpan: headings.length, bold: true, fillColor: '#e9f3ff' },
                '', '', '', '',
              ]]),
              headings.map((text) => ({ text, bold: true, fillColor: '#f5f6f8' })),
              ...group.debts.map(debtRow),
            ],
          },
        }
      }),
      ...(debts.length === 0 ? [{ text: paid ? 'Chưa có khoản đã trả.' : 'Chưa có khoản còn nợ.' }] : []),
    ],
  }
}

export function debtPdfFilename({ customer, paid = false, date = nowVietnamLocalInput().slice(0, 10) }) {
  if (!customer) return `Danh sách công nợ - ${date}.pdf`
  const name = clean(customer.name).replace(/[<>:"/\\|?*]/g, '-').replace(/[. ]+$/, '').slice(0, 80) || 'Khách hàng'
  return `${paid ? 'Công nợ đã trả' : 'Công nợ'} - ${name} - ${date}.pdf`
}

export async function downloadDebtPdf(options) {
  await pdfMake.createPdf(buildDebtPdf(options)).download(debtPdfFilename(options))
}
