/** Nháp ghi nợ gắn tab POS — localStorage (sống qua đóng trình duyệt). */

import { sellPrice } from './cartPricing'
import { roundingFor } from './cashRounding'
import { POS_STORAGE_KEY } from './posDraftStats'

export const POS_PENDING_DEBT_KEY = 'taphoa-pos-pending-debt-v1'
export const POS_DEBT_FORM_DRAFTS_KEY = 'taphoa-pos-debt-form-drafts-v1'

const LEGACY_PENDING = 'taphoa-pos-pending-debt'
const LEGACY_DRAFTS = 'taphoa-pos-debt-form-drafts'

function readJson(storage, key, fallback) {
  try {
    const raw = storage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw)
  } catch {
    return fallback
  }
}

function writeJson(storage, key, value) {
  try {
    storage.setItem(key, JSON.stringify(value))
  } catch {
    /* ignore quota */
  }
}

function migrateFromSessionStorage() {
  try {
    const legacyDrafts = readJson(sessionStorage, LEGACY_DRAFTS, null)
    if (legacyDrafts && typeof legacyDrafts === 'object') {
      const current = readJson(localStorage, POS_DEBT_FORM_DRAFTS_KEY, {})
      writeJson(localStorage, POS_DEBT_FORM_DRAFTS_KEY, { ...current, ...legacyDrafts })
      sessionStorage.removeItem(LEGACY_DRAFTS)
    }
    const legacyPending = readJson(sessionStorage, LEGACY_PENDING, null)
    if (legacyPending?.invoiceKey) {
      writeJson(localStorage, POS_PENDING_DEBT_KEY, legacyPending)
      sessionStorage.removeItem(LEGACY_PENDING)
    }
  } catch {
    /* ignore */
  }
}

migrateFromSessionStorage()

export function posDebtProductLabel(item) {
  const name = item.name?.replace(/\s*\r?\n\s*/g, ' ').trim() || 'Hàng'
  return `-${name} x${Number(item.qty) || 1}`
}

export function posDebtSaleItem(item) {
  return {
    lineId: item.lineId,
    productId: item.productId,
    qty: Number(item.qty) || 1,
    productUnitId: Number(item.unitId) > 0 ? item.unitId : null,
    variantId: Number(item.variantId) > 0 ? item.variantId : null,
    name: item.name,
    unitName: item.unitName,
    unitFactor: item.unitFactor,
    unitPrice: sellPrice(item),
  }
}

export function posDebtLineSource(item) {
  return String(item.lineId ?? [item.productId, item.productUnitId, item.variantId].join(':'))
}

export function removePosDebtLine(draft, source) {
  const state = readJson(localStorage, POS_STORAGE_KEY, null)
  const invoice = state?.invoices?.find(({ key }) => key === draft.invoiceKey)
  const savedItems = invoice?.items.map(posDebtSaleItem) || []
  const draftItem = draft.items.find((item) => posDebtLineSource(item) === source)
  const index = savedItems.findIndex((item) => posDebtLineSource(
    draftItem?.lineId == null ? { ...item, lineId: null } : item,
  ) === source)
  if (!draftItem || index < 0 || posCartSignature(savedItems) !== posCartSignature(draft.items)) {
    throw new Error('Giỏ hàng đã thay đổi. Hãy quay lại Bán hàng để kiểm tra hóa đơn.')
  }

  const items = savedItems.filter((_, position) => position !== index)
  const merchandise = items.reduce((sum, item) => sum + item.unitPrice * item.qty, 0)
  const discount = Math.min(Number(invoice.discount) || 0, merchandise)
  const payable = merchandise - discount
  const nextInvoice = { ...invoice, items: invoice.items.filter((_, position) => position !== index), discount }
  if (items.length === 0) {
    Object.assign(nextInvoice, { paymentMethod: 'CASH', paidInput: '' })
  }
  localStorage.setItem(POS_STORAGE_KEY, JSON.stringify({
    ...state,
    invoices: state.invoices.map((entry) => entry.key === invoice.key ? nextInvoice : entry),
  }))

  return {
    ...draft,
    items,
    discount,
    amount: payable + roundingFor('DEBT', payable),
    productNote: items.map(posDebtProductLabel).join('\n'),
  }
}

export function posCartSignature(items) {
  return (items || [])
    .map((it) => `${it.productId}:${it.productUnitId ?? it.unitId ?? ''}:${it.variantId ?? ''}:${Number(it.qty) || 1}`)
    .sort()
    .join('|')
}

function readAllDrafts() {
  return readJson(localStorage, POS_DEBT_FORM_DRAFTS_KEY, {})
}

function writeAllDrafts(all) {
  writeJson(localStorage, POS_DEBT_FORM_DRAFTS_KEY, all)
}

export function readDebtFormDraft(invoiceKey) {
  if (!invoiceKey) return null
  const d = readAllDrafts()[invoiceKey]
  return d && typeof d === 'object' ? d : null
}

export function saveDebtFormDraft(invoiceKey, form, cartItems, debtEntries) {
  if (!invoiceKey || !form) return
  const all = readAllDrafts()
  all[invoiceKey] = {
    debtType: form.debtType || '',
    customerName: form.customerName || '',
    parentRefType: form.parentRefType || '',
    parentName: form.parentName || '',
    pickerName: form.pickerName || '',
    pickerNameEdited: Boolean(form.pickerNameEdited),
    occurredAt: form.occurredAt || '',
    debtEntries,
    cartSignature: posCartSignature(cartItems),
    updatedAt: Date.now(),
  }
  writeAllDrafts(all)
}

export function clearDebtFormDraft(invoiceKey) {
  if (!invoiceKey) return
  const all = readAllDrafts()
  if (!all[invoiceKey]) return
  delete all[invoiceKey]
  writeAllDrafts(all)
}

export function posDebtFormDraftExists(invoiceKey) {
  return Boolean(readDebtFormDraft(invoiceKey)?.debtType)
}

/** Xóa nháp tab POS không còn tồn tại */
export function pruneStaleDebtDrafts(invoiceKeys) {
  const keep = new Set(invoiceKeys || [])
  const all = readAllDrafts()
  let changed = false
  for (const key of Object.keys(all)) {
    if (!keep.has(key)) {
      delete all[key]
      changed = true
    }
  }
  if (changed) writeAllDrafts(all)
}

export function savePosPendingDebt(meta) {
  if (!meta?.invoiceKey) return
  writeJson(localStorage, POS_PENDING_DEBT_KEY, meta)
}

export function readPosPendingDebt() {
  const p = readJson(localStorage, POS_PENDING_DEBT_KEY, null)
  return p?.invoiceKey ? p : null
}

export function clearPosPendingDebt() {
  try {
    localStorage.removeItem(POS_PENDING_DEBT_KEY)
  } catch {
    /* ignore */
  }
}

export function isCartChangedSinceDraft(invoiceKey, cartItems) {
  const draft = readDebtFormDraft(invoiceKey)
  if (!draft?.cartSignature) return false
  return draft.cartSignature !== posCartSignature(cartItems)
}
