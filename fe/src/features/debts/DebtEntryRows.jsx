import { Plus, Trash2 } from 'lucide-react'
import DatePicker from 'react-datepicker'
import MoneyInput from '../../shared/MoneyInput'
import { formatMoney, nowVietnamLocalInput } from '../../shared/format'
import { validateDebtAmount } from '../../shared/moneyValidation'
import { newRequestId } from '../../shared/requestId'
import { datePickerViProps, parseStrictDisplayDate, toYmd } from '../../shared/viDatePicker'
import { posDebtLineSource, posDebtProductLabel } from '../pos/posDebtDraft'
import InlineError from '../../shared/InlineError'

function displayDate(ymd) {
  return ymd.split('-').reverse().join('/')
}

function newProductLine(name = '', amount = '', note = '') {
  return { key: newRequestId(), name, amount, note }
}

export function newDebtEntry(date = displayDate(nowVietnamLocalInput().slice(0, 10))) {
  return { key: newRequestId(), date, lines: [newProductLine()] }
}

export function restoreDebtEntry(row) {
  if (row.lines) return row
  const { products = '', amount = '', note = '', ...entry } = row
  const lines = products.split(/\r?\n/).filter((line) => line.trim())
  if (!lines.length) lines.push('')
  return {
    ...entry,
    lines: lines.map((name, index) => newProductLine(name, index === 0 ? amount : '', index === 0 ? note : '')),
  }
}

export function invoiceDebtEntry(saved, date, invoice, cartChanged) {
  const entry = saved ? restoreDebtEntry(saved) : newDebtEntry(date)
  const lines = invoice.items.map((item, index) => {
    const source = posDebtLineSource(item)
    const prior = entry.lines.find((line) => line.source === source)
    const legacy = !cartChanged && !saved?.lines ? entry.lines[index] : undefined
    return {
      ...newProductLine(),
      ...prior,
      source,
      name: posDebtProductLabel(item),
      amount: String(Number(item.unitPrice) * (Number(item.qty) || 1)),
      note: prior?.note ?? legacy?.note ?? '',
    }
  })
  return { ...entry, lines, invoiceAmount: Number(invoice.amount) }
}

function productTotal(row) {
  return row.lines.reduce((total, line) => total + (Number(line.amount) || 0), 0)
}

export function entryAmount(row) {
  return row.invoiceAmount ?? productTotal(row)
}

export function hasDebtEntryContent(row) {
  return row.lines.some((line) => line.name.trim() || line.note.trim() || line.amount)
}

function entryProductNote(row) {
  return row.lines.flatMap(({ name, amount, note }) => {
    name = name.trim()
    note = note.trim()
    if (!name && !amount && !note) return []
    const details = [name || 'Khoản nợ']
    if (amount !== '') details.push(formatMoney(amount))
    if (note) details.push(`Ghi chú: ${note.replace(/\s*\n\s*/g, ' ')}`)
    return details.join(' · ')
  }).join('\n')
}

export function validateDebtEntries(rows) {
  const errors = {}
  for (const row of rows) {
    const fields = {}
    if (!parseStrictDisplayDate(row.date)) fields.date = 'Ngày lấy không hợp lệ'
    const missing = row.lines.findIndex((line) => (line.name.trim() || line.note.trim()) && line.amount === '')
    const money = validateDebtAmount(entryAmount(row))
    if (missing >= 0) fields.amount = `Nhập số tiền cho sản phẩm ${missing + 1}`
    else if (!money.ok) fields.amount = money.message
    if (entryProductNote(row).length > 2000) fields.note = 'Sản phẩm và ghi chú tối đa 2000 ký tự'
    if (Object.keys(fields).length) errors[row.key] = fields
  }
  return errors
}

export function debtEntryPayload(row, time = '00:00') {
  return {
    occurredAt: `${toYmd(parseStrictDisplayDate(row.date))}T${time}:00`,
    amount: entryAmount(row),
    productNote: entryProductNote(row),
  }
}

function DebtEntryDate({ row, error, loading, onChange }) {
  return (
    <DatePicker
      {...datePickerViProps}
      id={`debt-date-${row.key}`}
      selected={parseStrictDisplayDate(row.date)}
      value={row.date}
      onChangeRaw={(event) => {
        if (event?.target instanceof HTMLInputElement) onChange(event.target.value)
      }}
      onChange={(selected) => {
        if (selected) onChange(displayDate(toYmd(selected)))
      }}
      placeholderText="dd/MM/yyyy"
      disabled={loading}
      showMonthDropdown
      showYearDropdown
      dropdownMode="select"
      calendarClassName="debt-date-calendar"
      popperClassName="debt-date-popper"
      popperPlacement="bottom-start"
      showPopperArrow={false}
      ariaInvalid={Boolean(error).toString()}
      className="datepicker-input"
    />
  )
}

export default function DebtEntryRows({ rows, errors, loading, invoiceTitle, onChange, onAdd, onRemove, onRemoveInvoiceLine }) {
  return (
    <div className="form-section debt-entry-section">
      <h2 className="form-section-title">Các khoản nợ</h2>
      <div className="debt-entry-list">
        <div className="debt-item-head" aria-hidden="true">
          <span>Ngày lấy <span className="req">*</span></span>
          <span>Sản phẩm</span>
          <span>Thành tiền <span className="req">*</span></span>
          <span>Ghi chú</span>
        </div>
        {rows.map((row, index) => {
          const error = errors[row.key] || {}
          const invoiceRow = row.invoiceAmount != null
          const updateLine = (key, field, value) => onChange(
            row.key, 'lines', row.lines.map((line) => line.key === key ? { ...line, [field]: value } : line),
          )
          const removeLine = (line) => {
            if (invoiceRow) onRemoveInvoiceLine(line.source)
            else if (row.lines.length === 1) onRemove(row.key)
            else onChange(row.key, 'lines', row.lines.filter((item) => item.key !== line.key))
          }

          return (
            <div key={row.key} className="debt-entry-row" role="group" aria-label={invoiceRow ? invoiceTitle : `Khoản nợ ${index + 1}`}>
              {row.lines.map((line, lineIndex) => (
                <div key={line.key} className="debt-item-line" role="group" aria-label={`Dòng sản phẩm ${lineIndex + 1}`}>
                  {lineIndex === 0 ? (
                    <div className="debt-item-date">
                      <label className="debt-item-label" htmlFor={`debt-date-${row.key}`}>Ngày lấy</label>
                      <DebtEntryDate row={row} error={error.date} loading={loading}
                        onChange={(date) => onChange(row.key, 'date', date)} />
                    </div>
                  ) : (
                    <div className="debt-item-date">
                      <span className="debt-item-label">Ngày lấy</span>
                      <span className="debt-product-date">{row.date}</span>
                    </div>
                  )}
                  <label className="field debt-item-name">
                    <span className="debt-item-label">Sản phẩm</span>
                    <input type="text" aria-label={`Sản phẩm ${lineIndex + 1}`} maxLength={2000}
                      readOnly={invoiceRow} disabled={loading} value={line.name}
                      onChange={(event) => updateLine(line.key, 'name', event.target.value)} />
                  </label>
                  <label className="field">
                    <span className="debt-item-label">Thành tiền</span>
                    <MoneyInput aria-label={`Thành tiền sản phẩm ${lineIndex + 1}`} maxDigits={8}
                      readOnly={invoiceRow} disabled={loading} value={line.amount}
                      aria-invalid={Boolean(error.amount && !invoiceRow && !line.amount)}
                      onValueChange={(amount) => updateLine(line.key, 'amount', amount)} />
                  </label>
                  <label className="field">
                    <span className="debt-item-label">Ghi chú</span>
                    <textarea aria-label={`Ghi chú sản phẩm ${lineIndex + 1}`} rows={1} maxLength={2000}
                      disabled={loading} value={line.note}
                      onChange={(event) => updateLine(line.key, 'note', event.target.value)} />
                  </label>
                  <button type="button" className="btn danger debt-item-remove" disabled={loading}
                    aria-label={`Xóa dòng sản phẩm ${lineIndex + 1}`} title="Xóa dòng"
                    onClick={() => removeLine(line)}>
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </div>
              ))}
              {Object.values(error).map((message) => <InlineError as="span" key={message} className="field-error" role="alert">{message}</InlineError>)}
            </div>
          )
        })}
      </div>
      <div className="debt-entry-footer">
        <button type="button" className="btn debt-add-line" disabled={loading} onClick={onAdd}>
          <Plus size={16} aria-hidden="true" /> Thêm dòng
        </button>
      </div>
    </div>
  )
}
