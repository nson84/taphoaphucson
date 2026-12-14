import pdfMake from 'pdfmake/build/pdfmake.js'
import pdfFonts from 'pdfmake/build/vfs_fonts.js'
import { api } from '../../shared/api'
import { formatDate, formatMoney, formatTime, nowVietnamLocalInput } from '../../shared/format'

pdfMake.addVirtualFileSystem(pdfFonts)

const PAGE_SIZE = 200

async function readCatalog() {
  const fetchPage = (page) => api(`/api/products?page=${page}&size=${PAGE_SIZE}`)
  const firstPage = await fetchPage(0)
  const products = [...firstPage.content]
  const catalogChanged = () => new Error('Danh mục đã thay đổi trong lúc xuất PDF. Vui lòng thử lại.')

  for (let page = 1; page < firstPage.totalPages; page += 1) {
    const result = await fetchPage(page)
    if (result.totalElements !== firstPage.totalElements) throw catalogChanged()
    products.push(...result.content)
  }

  const uniqueCount = new Set(products.map(({ id }) => id)).size
  if (products.length !== firstPage.totalElements || uniqueCount !== products.length) {
    throw catalogChanged()
  }
  return products
}

function cleanCell(value) {
  return String(value ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFD]/g, '').trim()
}

function productRow(product, index) {
  const codes = [product.sku, product.barcode].map(cleanCell).filter(Boolean)
  const name = cleanCell(product.name) || '—'
  const right = (text) => ({ text, alignment: 'right' })

  return [
    right(String(index + 1)),
    [...new Set(codes)].join('\n') || '—',
    product.active ? name : `${name} (ngừng)`,
    cleanCell(product.category) || '—',
    right(formatMoney(product.sellPrice)),
    right(formatMoney(product.costPrice)),
    right(String(product.stockQty ?? 0)),
    cleanCell(product.unit) || '—',
    product.createdAt ? `${formatDate(product.createdAt)} ${formatTime(product.createdAt)}` : '—',
  ]
}

export async function downloadProductPdf() {
  const products = await readCatalog()
  const today = new Date()
  const headings = ['STT', 'Mã hàng', 'Tên hàng', 'Nhóm', 'Giá bán', 'Giá vốn', 'Tồn kho', 'Đơn vị', 'Thời gian tạo']
  const rows = products.length > 0
    ? products.map(productRow)
    : [[{ text: 'Chưa có hàng hóa', colSpan: headings.length, alignment: 'center' }, ...headings.slice(1).map(() => '')]]

  const document = {
    info: { title: 'Danh sách hàng hóa' },
    pageSize: 'A4',
    pageOrientation: 'landscape',
    pageMargins: [32, 32, 32, 38],
    defaultStyle: { fontSize: 9 },
    footer: (page, pages) => ({ text: `Trang ${page}/${pages}`, alignment: 'center', margin: [0, 10, 0, 0] }),
    content: [
      { text: 'Danh sách hàng hóa', fontSize: 18, bold: true },
      { text: `${products.length.toLocaleString('vi-VN')} sản phẩm · ${formatDate(today)}`, margin: [0, 5, 0, 14] },
      {
        layout: 'lightHorizontalLines',
        table: {
          headerRows: 1,
          dontBreakRows: true,
          widths: [25, 92, '*', 84, 62, 62, 38, 52, 95],
          body: [headings.map((text) => ({ text, bold: true, fillColor: '#e6f4ed' })), ...rows],
        },
      },
    ],
  }

  await pdfMake.createPdf(document).download(`danh-sach-hang-hoa-${nowVietnamLocalInput().slice(0, 10)}.pdf`)
}
