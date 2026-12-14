/**
 * Parse ô tìm POS: mã số, tên, hoặc kết hợp `123-(bánh mì)`.
 * @param {string} raw
 * @returns {{ barcode: string, name: string, kind: 'empty'|'barcode'|'text'|'compound' }}
 */
export function parsePosSearchQuery(raw) {
  const s = String(raw || '').trim()
  if (!s) return { barcode: '', name: '', kind: 'empty' }

  const compound = s.match(/^(\d+)-\((.*)$/)
  if (compound) {
    let name = compound[2]
    if (name.endsWith(')')) name = name.slice(0, -1)
    return { barcode: compound[1], name: name.trim(), kind: 'compound' }
  }

  if (/^\d+-$/.test(s)) {
    return { barcode: s.slice(0, -1), name: '', kind: 'compound' }
  }

  if (/^\d+$/.test(s)) {
    return { barcode: s, name: '', kind: 'barcode' }
  }

  return { barcode: '', name: s, kind: 'text' }
}

/**
 * Khi gõ Space hoặc `-` sau dãy số → chèn `-()` và đặt con trỏ trong ngoặc.
 * @param {string} prev
 * @param {string} next
 * @returns {{ value: string, caret: number|null } | null} null = không đổi gì đặc biệt
 */
export function applyBarcodeNameShortcut(prev, next) {
  const p = String(prev ?? '')
  const n = String(next ?? '')
  if (n === p) return null

  if (/^\d+$/.test(p) && (n === `${p} ` || n === `${p}-`)) {
    return { value: `${p}-()`, caret: p.length + 2 }
  }

  // Dán dạng `123-text` (không ngoặc) → chuẩn hóa thành `123-(text)`
  const loose = n.match(/^(\d+)-([^(].*)$/)
  if (loose && !n.includes('(')) {
    const digits = loose[1]
    const rest = loose[2].replace(/\)$/, '')
    return { value: `${digits}-(${rest})`, caret: digits.length + 2 + rest.length }
  }

  return null
}

/**
 * Sản phẩm có mã (chính/SKU/phụ) chứa tiền tố barcode.
 * @param {{ barcode?: string, sku?: string, barcodes?: string[] }} p
 * @param {string} barcodePrefix
 */
export function productMatchesBarcodePrefix(p, barcodePrefix) {
  const prefix = String(barcodePrefix || '').trim().toLowerCase()
  if (!prefix) return true
  const codes = [
    p?.barcode,
    p?.sku,
    ...(Array.isArray(p?.barcodes) ? p.barcodes : []),
  ]
    .filter(Boolean)
    .map((c) => String(c).toLowerCase())
  return codes.some((c) => c.includes(prefix))
}

/**
 * @param {{ barcode?: string, sku?: string, barcodes?: string[], name?: string }} p
 * @param {{ barcode: string, name: string }} parts
 */
export function productMatchesPosQuery(p, parts) {
  const nameTerms = String(parts?.name || '').toLowerCase().split(/\s+/).filter(Boolean)
  if (parts?.barcode && !productMatchesBarcodePrefix(p, parts.barcode)) return false
  const name = String(p?.name || '').toLowerCase()
  return Boolean(parts?.barcode || nameTerms.length) && nameTerms.every((term) => name.includes(term))
}

export async function findCompoundProducts(parts, loadPage, isCurrent, limit = 40) {
  const matches = new Map()
  let page = 0
  let totalPages = 1

  while (page < totalPages && matches.size < limit && isCurrent()) {
    const data = await loadPage(parts.barcode, page)
    if (!isCurrent()) return []
    for (const product of data.content || []) {
      if (productMatchesPosQuery(product, parts)) matches.set(product.id, product)
    }
    totalPages = data.totalPages
    page += 1
  }

  return [...matches.values()].slice(0, limit)
}
