import { Building2, User } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import DatePicker from 'react-datepicker'
import { Link, useBlocker, useLocation, useNavigate, useParams } from 'react-router-dom'
import { api } from '../../shared/api'
import { createRequestIdHolder } from '../../shared/requestId'
import { resolveSaleUnitId } from '../pos/saleUnit'
import ConfirmDialog from '../../shared/ConfirmDialog'
import { formatCustomerDisplayName } from '../../shared/customerName'
import { useToast } from '../../shared/ToastContext'
import MoneyInput from '../../shared/MoneyInput'
import DebtEntryRows, {
  debtEntryPayload, entryAmount, hasDebtEntryContent, invoiceDebtEntry, newDebtEntry, restoreDebtEntry, validateDebtEntries,
} from './DebtEntryRows'
import { formatMoney, nowVietnamLocalInput, toApiDateTime } from '../../shared/format'
import { validateDebtAmount } from '../../shared/moneyValidation'
import {
  acceptValidDateChange,
  datePickerViProps,
  parseDateTimeLocal,
  parseStrictDisplayDate,
  toYmd,
} from '../../shared/viDatePicker'
import {
  clearDebtFormDraft,
  clearPosPendingDebt,
  isCartChangedSinceDraft,
  readDebtFormDraft,
  removePosDebtLine,
  saveDebtFormDraft,
  savePosPendingDebt,
} from '../pos/posDebtDraft'
import {
  COMPANY_REF_TYPES,
  encodeParentRef,
  isCompanyRefType,
  parseParentRef,
  parentRefMeta,
  parentRefNameMaxLength,
  parentRefPlaceholder,
  stripParentRefNameInput,
} from '../../shared/parentRef'
import InlineError from '../../shared/InlineError'

const PERSONAL_RELATION_OPTIONS = [
  { value: '', label: 'Không chọn' },
  { value: 'PARENT', label: 'Bố Mẹ' },
  { value: 'GRANDPARENT', label: 'Ông Bà' },
]

const empty = {
  debtType: '',
  customerName: '',
  parentRefType: '',
  parentName: '',
  pickerName: '',
  pickerNameEdited: false,
  amount: '',
  productNote: '',
  occurredAt: nowVietnamLocalInput(),
}

function validateForm(form, singleDebt) {
  const errors = {}
  const isCompany = form.debtType === 'COMPANY'
  const name = form.customerName.trim()
  const pickerName = form.pickerName.trim()

  if (!form.debtType) {
    errors.debtType = 'Chọn loại nợ'
  }

  if (!name) {
    errors.customerName = isCompany ? 'Tên xưởng không được trống' : 'Tên khách hàng không được trống'
  } else if (name.length > 80) {
    errors.customerName = isCompany ? 'Tên xưởng tối đa 80 ký tự' : 'Tên khách hàng tối đa 80 ký tự'
  }

  const parentName = form.parentName.trim()
  const parentMax = parentRefNameMaxLength(
    form.parentRefType || (isCompany ? 'COMPANY_OWNER' : ''),
  )
  if (isCompany && !isCompanyRefType(form.parentRefType)) {
    errors.parentName = 'Chọn chủ xưởng hoặc nhân viên xưởng'
  } else if (parentName.length > parentMax) {
    errors.parentName = form.parentRefType
      ? `Tên ${parentRefMeta(form.parentRefType).short} tối đa ${parentMax} ký tự`
      : `Ghi chú quan hệ tối đa ${parentMax} ký tự`
  }

  if (!pickerName) {
    errors.pickerName = isCompany
      ? 'Tên khách hàng lấy không được trống'
      : 'Tên người lấy không được trống'
  } else if (pickerName.length > 80) {
    errors.pickerName = 'Tên người lấy tối đa 80 ký tự'
  }

  if (singleDebt) {
    if (!parseDateTimeLocal(form.occurredAt)) errors.occurredAt = 'Ngày lấy không hợp lệ'
    const money = validateDebtAmount(form.amount)
    if (!money.ok) errors.amount = money.message
    if (form.productNote.trim().length > 2000) errors.productNote = 'Ghi chú sản phẩm tối đa 2000 ký tự'
  }

  return errors
}

function mapApiErrorToFields(message) {
  const msg = message || 'Có lỗi xảy ra'
  const lower = msg.toLowerCase()
  if (lower.includes('loại nợ')) return { debtType: msg }
  if (lower.startsWith('tên xưởng') || lower.includes('tên khách / xưởng')) {
    return { customerName: msg }
  }
  if (
    lower.includes('bố/mẹ') ||
    lower.includes('bố mẹ') ||
    lower.includes('ông bà') ||
    lower.includes('xưởng') ||
    lower.includes('tham chiếu')
  ) {
    return { parentName: msg }
  }
  if (lower.includes('công ty') || lower.includes('tên khách') || lower.includes('80 ký tự')) {
    return { customerName: msg }
  }
  if (lower.includes('người lấy') || lower.includes('khách hàng lấy')) {
    return { pickerName: msg }
  }
  if (lower.includes('ngày') || lower.includes('giờ') || lower.includes('thời gian')) {
    return { occurredAt: msg }
  }
  if (lower.includes('ghi chú sản phẩm')) {
    return { productNote: msg }
  }
  if (
    lower.includes('số tiền') ||
    lower.includes('tròn nghìn') ||
    lower.includes('dưới dạng') ||
    lower.includes('không thể dưới') ||
    lower.includes('1.000') ||
    lower.includes('10.000.000')
  ) {
    return { amount: msg }
  }
  return { form: msg }
}

const POS_STORAGE_KEY = 'taphoa-pos-state-v1'

function clearPosInvoice(invoiceKey) {
  if (!invoiceKey) return
  try {
    const s = JSON.parse(localStorage.getItem(POS_STORAGE_KEY) || 'null')
    if (!s?.invoices?.length) return
    let next = s.invoices.filter((i) => i.key !== invoiceKey)
    if (next.length === 0) {
      next = [
        {
          key: `inv-${Date.now()}`,
          title: 'Hóa đơn 1',
          items: [],
          note: '',
          customerName: '',
          customerId: null,
          discount: 0,
          paymentMethod: 'CASH',
          paidInput: '',
        },
      ]
    } else {
      next = next.map((inv, idx) => ({ ...inv, title: `Hóa đơn ${idx + 1}` }))
    }
    const activeKey = next.some((i) => i.key === s.activeKey) ? s.activeKey : next[0].key
    localStorage.setItem(
      POS_STORAGE_KEY,
      JSON.stringify({ invoices: next, activeKey, postSale: null }),
    )
  } catch {
    /* ignore */
  }
}

/** Các trường người dùng sửa được — dùng so sánh "đang sửa dở". */
function debtFormSnapshot(f) {
  return JSON.stringify([
    f.debtType,
    f.customerName,
    f.parentRefType,
    f.parentName,
    f.pickerName,
    f.amount,
    f.productNote,
    f.occurredAt,
  ])
}

export default function DebtFormPage() {
  const { id } = useParams()
  const isEdit = Boolean(id)
  const navigate = useNavigate()
  const location = useLocation()
  const toast = useToast()
  /** Chỉ luồng bán hàng → GHI NỢ (có state fromPos). Ghi nợ từ menu Tổng hợp không dùng. */
  const isPosDebtFlow = Boolean(location.state?.fromPos && location.state?.invoiceKey)
  const isBatchEntry = !isEdit
  const posDraft = isPosDebtFlow ? location.state : null
  const invoiceLeaveLabel = posDraft?.invoiceTitle || 'hóa đơn này'

  useEffect(() => {
    if (isPosDebtFlow) return
    clearPosPendingDebt()
  }, [isPosDebtFlow])

  const [form, setForm] = useState(empty)
  const [debtEntries, setDebtEntries] = useState(() => [newDebtEntry()])
  const [entryErrors, setEntryErrors] = useState({})
  /** Sửa nợ: ảnh chụp form lúc tải xong, để biết đang sửa dở (null = chưa tải xong). */
  const [editBaseline, setEditBaseline] = useState(null)
  const notifiedCartChangeKey = useRef(null)
  const [paid, setPaid] = useState(false)
  const [fieldErrors, setFieldErrors] = useState({})
  const [loading, setLoading] = useState(false)
  /** Khóa chống trùng hóa đơn khi bấm lưu lại sau lỗi mạng */
  const [saleRequestIds] = useState(createRequestIdHolder)
  const [debtRequestIds] = useState(createRequestIdHolder)
  const [confirmReactivate, setConfirmReactivate] = useState(false)
  const [confirmLeave, setConfirmLeave] = useState(false)
  /** 'blocker' | 'backPos' */
  const [leaveMode, setLeaveMode] = useState(null)
  const occurredRawRef = useRef('')
  const occurredFocusDisplayRef = useRef('')
  const occurredDirtyRef = useRef(false)
  const keepOccurredErrorRef = useRef(false)
  const formRef = useRef(form)
  formRef.current = form
  const bypassLeaveBlockRef = useRef(false)
  const nameSuggestRef = useRef(null)
  const suggestSeq = useRef(0)
  const [suggestions, setSuggestions] = useState([])
  const [showSuggest, setShowSuggest] = useState(false)
  const [suggestLoading, setSuggestLoading] = useState(false)

  const isCompany = form.debtType === 'COMPANY'
  const typeChosen = Boolean(form.debtType)
  const totalDebtAmount = debtEntries.reduce((sum, row) => sum + entryAmount(row), 0)
  const hasLegacyRelation = Boolean(form.parentRefType) && !isCompany &&
    !PERSONAL_RELATION_OPTIONS.some(({ value }) => value === form.parentRefType)
  const hasDebtEntries = isBatchEntry && (
    debtEntries.length > 1 || debtEntries.some(hasDebtEntryContent)
  )

  /** Tạo nợ thường: đã nhập gì đó. Sửa nợ: khác dữ liệu đã tải. (Luồng từ POS luôn được bảo vệ.) */
  const formDirty = isEdit
    ? editBaseline !== null && debtFormSnapshot(form) !== editBaseline
    : [form.customerName, form.parentName, form.pickerName, form.amount, form.productNote].some(
        (v) => String(v ?? '').trim() !== '',
      ) || hasDebtEntries

  const shouldBlockLeave = !paid && (isPosDebtFlow || formDirty)

  const blocker = useBlocker(({ currentLocation, nextLocation }) => {
    if (!shouldBlockLeave || bypassLeaveBlockRef.current) return false
    return (
      currentLocation.pathname !== nextLocation.pathname ||
      currentLocation.search !== nextLocation.search
    )
  })

  useEffect(() => {
    if (blocker.state !== 'blocked') return
    setLeaveMode('blocker')
    setConfirmLeave(true)
  }, [blocker.state])

  useEffect(() => {
    if (!shouldBlockLeave) return undefined
    const onBeforeUnload = (e) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [shouldBlockLeave])

  function persistPosDebtDraft() {
    if (!posDraft?.invoiceKey) return
    saveDebtFormDraft(posDraft.invoiceKey, formRef.current, posDraft.items, debtEntries)
    savePosPendingDebt({
      invoiceKey: posDraft.invoiceKey,
      invoiceTitle: posDraft.invoiceTitle,
    })
  }

  function openLeaveConfirm(mode) {
    setLeaveMode(mode)
    setConfirmLeave(true)
  }

  function stayOnDebtForm() {
    setConfirmLeave(false)
    setLeaveMode(null)
    if (blocker.state === 'blocked') blocker.reset?.()
  }

  function confirmLeaveDebtForm() {
    persistPosDebtDraft()
    const mode = leaveMode
    setConfirmLeave(false)
    setLeaveMode(null)
    if (mode === 'blocker') {
      blocker.proceed?.()
      return
    }
    bypassLeaveBlockRef.current = true
    if (mode === 'backPos') {
      navigate('/pos', {
        state: {
          resumeInvoiceKey: posDraft?.invoiceKey,
          resumeDebtForInvoice: posDraft?.invoiceKey,
        },
      })
    }
  }

  function backToPosInvoice() {
    if (!posDraft?.invoiceKey) return
    openLeaveConfirm('backPos')
  }

  function removeInvoiceLine(source) {
    const { invoiceKey } = posDraft
    try {
      const nextDraft = removePosDebtLine(posDraft, source)
      if (nextDraft.items.length === 0) {
        clearDebtFormDraft(invoiceKey)
        clearPosPendingDebt()
        bypassLeaveBlockRef.current = true
        navigate('/pos', { replace: true, state: { resumeInvoiceKey: invoiceKey } })
        return
      }

      const [invoiceRow, ...otherRows] = debtEntries
      const nextInvoiceRow = invoiceDebtEntry(invoiceRow, invoiceRow.date, nextDraft, false)
      saveDebtFormDraft(invoiceKey, formRef.current, nextDraft.items, [nextInvoiceRow, ...otherRows])
      navigate('/debts/new', { replace: true, state: nextDraft })
    } catch (error) {
      toast.error(error.message || 'Không thể xóa dòng khỏi hóa đơn.')
    }
  }

  function cancelDebtForm() {
    if (isPosDebtFlow) {
      backToPosInvoice()
      return
    }
    navigate(-1)
  }

  useEffect(() => {
    if (!isEdit) {
      const base = { ...empty, occurredAt: nowVietnamLocalInput() }
      if (isPosDebtFlow && posDraft?.invoiceKey) {
        const saved = readDebtFormDraft(posDraft.invoiceKey)
        const amountFromPos =
          posDraft.amount != null ? String(Math.round(Number(posDraft.amount))) : base.amount
        const noteFromPos =
          posDraft.productNote != null ? String(posDraft.productNote) : base.productNote
        const [savedInvoiceRow, ...savedOtherRows] = saved?.debtEntries || []
        const cartChanged = isCartChangedSinceDraft(posDraft.invoiceKey, posDraft.items)
        if (cartChanged && notifiedCartChangeKey.current !== location.key) {
          notifiedCartChangeKey.current = location.key
          toast.notify(
            'Giỏ hàng đã thay đổi. Số tiền và ghi chú hàng đã được cập nhật theo hóa đơn trên quầy. Vui lòng kiểm tra lại trước khi lưu.',
            'info',
            6500,
          )
        }
        const oldDate = (saved?.occurredAt || base.occurredAt).slice(0, 10).split('-').reverse().join('/')
        setDebtEntries([
          invoiceDebtEntry(savedInvoiceRow, oldDate, posDraft, cartChanged),
          ...savedOtherRows.map(restoreDebtEntry),
        ])
        setEntryErrors({})
        if (saved?.debtType) {
          const customerName = saved.customerName || ''
          const pickerNameEdited = saved.pickerNameEdited ?? Boolean(saved.pickerName)
          setForm({
            ...base,
            debtType: saved.debtType,
            customerName,
            parentRefType: saved.parentRefType || '',
            parentName: saved.parentName || '',
            pickerName: saved.debtType === 'PERSONAL' && !pickerNameEdited
              ? customerName
              : saved.pickerName || '',
            pickerNameEdited,
            occurredAt: saved.occurredAt || base.occurredAt,
            amount: amountFromPos,
            productNote: noteFromPos,
          })
        } else {
          setForm({
            ...base,
            amount: amountFromPos,
            productNote: noteFromPos,
          })
        }
      } else {
        setDebtEntries([newDebtEntry()])
        setEntryErrors({})
        const pre = location.state?.prefillCustomer
        if (pre?.name) {
          const company = Boolean(pre.company)
          const ref = parseParentRef(pre.parentName || '')
          setForm({
            ...base,
            debtType: company ? 'COMPANY' : 'PERSONAL',
            customerName: pre.name || '',
            parentName: pre.parentName || '',
            parentRefType: company
              ? isCompanyRefType(ref.type)
                ? ref.type
                : 'COMPANY_OWNER'
              : ref.type || '',
            pickerName: company ? '' : pre.name,
          })
        } else {
          setForm(base)
        }
      }
      setPaid(false)
      setFieldErrors({})
      setSuggestions([])
      setShowSuggest(false)
      return
    }
    api(`/api/debts/${id}`)
      .then((d) => {
        const loaded = {
          debtType: d.debtType || 'PERSONAL',
          customerName: d.customerName || '',
          ...(() => {
            const company = (d.debtType || '') === 'COMPANY'
            const ref = parseParentRef(d.parentName || '')
            // Xưởng: bắt buộc map đúng Chủ / Nhân viên từ parentName đã lưu
            if (company) {
              const type = isCompanyRefType(ref.type) ? ref.type : 'COMPANY_OWNER'
              return {
                parentRefType: type,
                parentName: isCompanyRefType(ref.type) ? ref.name : '',
              }
            }
            return { parentRefType: ref.type, parentName: ref.name }
          })(),
          pickerName: d.pickerName || '',
          amount: d.amount != null ? String(Math.round(Number(d.amount))) : '',
          productNote: d.productNote || '',
          occurredAt: d.occurredAt ? d.occurredAt.slice(0, 16) : nowVietnamLocalInput(),
        }
        setForm(loaded)
        setEditBaseline(debtFormSnapshot(loaded))
        setPaid(Boolean(d.paid))
        setFieldErrors({})
        setShowSuggest(false)
      })
      .catch((e) => setFieldErrors({ form: e.message }))
  }, [id, isEdit, isPosDebtFlow, location.key, posDraft?.invoiceKey, posDraft?.amount, posDraft?.productNote, posDraft?.items, toast])

  useEffect(() => {
    if (!isPosDebtFlow || !posDraft?.invoiceKey || paid) return
    const t = setTimeout(() => {
      saveDebtFormDraft(posDraft.invoiceKey, formRef.current, posDraft.items, debtEntries)
      savePosPendingDebt({
        invoiceKey: posDraft.invoiceKey,
        invoiceTitle: posDraft.invoiceTitle,
      })
    }, 700)
    return () => clearTimeout(t)
  }, [form, debtEntries, isPosDebtFlow, paid, posDraft?.invoiceKey, posDraft?.invoiceTitle, posDraft?.items])

  useEffect(() => {
    if (paid || !typeChosen) {
      setSuggestions([])
      setShowSuggest(false)
      return
    }
    const q = form.customerName.trim()
    if (q.length < 1) {
      setSuggestions([])
      setShowSuggest(false)
      setSuggestLoading(false)
      return
    }
    const seq = ++suggestSeq.current
    setSuggestLoading(true)
    const t = setTimeout(() => {
      // suggest=true: gồm cả khách hết nợ / chưa từng nợ (không chỉ còn dư như Tổng hợp)
      // nameOnly: tránh "Nhà" khớp nhầm quan hệ/xưởng
      api(
        `/api/customers?q=${encodeURIComponent(q)}&page=0&size=8&nameOnly=true&suggest=true`,
        { inlineErrors: true },
      )
        .then((res) => {
          if (seq !== suggestSeq.current) return
          const list = res.content || []
          // Không lọc cứng theo c.company — cờ này chỉ true khi đã từng có nợ xưởng,
          // lọc sẽ làm mất gợi ý khi tạo khoản mới / khách cá nhân.
          setSuggestions(list)
          // Khi sửa: không tự xổ gợi ý (tránh chọn nhầm khách khác → mất vai trò Bác/…)
          if (!isEdit) setShowSuggest(true)
        })
        .catch(() => {
          if (seq !== suggestSeq.current) return
          setSuggestions([])
        })
        .finally(() => {
          if (seq === suggestSeq.current) setSuggestLoading(false)
        })
    }, 200)
    return () => clearTimeout(t)
  }, [form.customerName, paid, typeChosen, isEdit])

  useEffect(() => {
    function onDocClick(e) {
      if (nameSuggestRef.current && !nameSuggestRef.current.contains(e.target)) {
        setShowSuggest(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [])

  function shouldAutofillPicker(current) {
    return !isEdit && current.debtType === 'PERSONAL' && !current.pickerNameEdited
  }

  function withCustomerName(current, customerName) {
    return {
      ...current,
      customerName,
      pickerName: shouldAutofillPicker(current) ? customerName : current.pickerName,
    }
  }

  function update(field, value) {
    setForm((prev) => {
      if (field === 'customerName') return withCustomerName(prev, value)
      if (field === 'pickerName') return { ...prev, pickerName: value, pickerNameEdited: true }
      return { ...prev, [field]: value }
    })
    const clearPickerError = field === 'customerName' && shouldAutofillPicker(form) && value.trim()
    setFieldErrors((prev) => {
      if (!prev[field] && !prev.form && !(clearPickerError && prev.pickerName)) return prev
      const next = { ...prev }
      delete next[field]
      delete next.form
      if (clearPickerError) delete next.pickerName
      return next
    })
  }

  function pickCustomerSuggestion(customer) {
    const ref = parseParentRef(customer.parentName || '')
    const customerName = customer.name || ''
    setForm((prev) => {
      const company = prev.debtType === 'COMPANY'
      const parentRefType = company
        ? isCompanyRefType(ref.type)
          ? ref.type
          : 'COMPANY_OWNER'
        : ref.type
      const rawName = company && !isCompanyRefType(ref.type) ? '' : ref.name
      return {
        ...withCustomerName(prev, customerName),
        parentRefType,
        // Bỏ tiền tố lặp "Xưởng: Xưởng: …" khi đổ vào ô nhập
        parentName: stripParentRefNameInput(parentRefType, rawName),
      }
    })
    setShowSuggest(false)
    setSuggestions([])
    setFieldErrors((prev) => {
      const next = { ...prev }
      delete next.customerName
      delete next.parentName
      delete next.form
      if (shouldAutofillPicker(form) && customerName.trim()) delete next.pickerName
      return next
    })
  }

  function chooseType(debtType) {
    setForm((prev) => ({
      ...prev,
      debtType,
      parentRefType: debtType === 'COMPANY' ? 'COMPANY_OWNER' : '',
      parentName: '',
      occurredAt: prev.occurredAt || nowVietnamLocalInput(),
      // Autofill từ hóa đơn POS (cá nhân / xưởng giống nhau)
      amount:
        posDraft?.amount != null
          ? String(Math.round(Number(posDraft.amount)))
          : prev.amount,
      productNote: posDraft?.productNote != null ? posDraft.productNote : prev.productNote,
    }))
    setFieldErrors({})
  }

  function setOccurredAt(value, { clearError = true } = {}) {
    setForm((prev) => ({ ...prev, occurredAt: value }))
    occurredRawRef.current = ''
    if (!clearError) return
    setFieldErrors((prev) => {
      if (!prev.occurredAt && !prev.form) return prev
      const next = { ...prev }
      delete next.occurredAt
      delete next.form
      return next
    })
  }

  function setOccurredDate(date, options) {
    const time = formRef.current.occurredAt.slice(11) || nowVietnamLocalInput().slice(11)
    setOccurredAt(`${date}T${time}`, options)
  }

  function resetOccurredDateToToday(message) {
    keepOccurredErrorRef.current = Boolean(message)
    setOccurredDate(nowVietnamLocalInput().slice(0, 10), { clearError: !message })
    setFieldErrors((prev) => {
      const next = { ...prev }
      delete next.form
      if (message) next.occurredAt = message
      else delete next.occurredAt
      return next
    })
  }

  function onOccurredAtFocus(e) {
    const display = e.target.value
    occurredFocusDisplayRef.current = display
    occurredRawRef.current = display
    occurredDirtyRef.current = false
  }

  function onOccurredAtChangeRaw(e) {
    if (e?.target && typeof e.target.value === 'string') {
      occurredRawRef.current = e.target.value
      occurredDirtyRef.current = e.target.value.trim() !== occurredFocusDisplayRef.current.trim()
    }
  }

  function onOccurredAtBlur() {
    if (!occurredDirtyRef.current) {
      occurredRawRef.current = ''
      return
    }
    occurredDirtyRef.current = false
    const raw = (occurredRawRef.current || '').trim()
    if (!raw) {
      resetOccurredDateToToday('Ngày lấy không được trống — đã đặt lại về hôm nay')
      return
    }
    if (raw === occurredFocusDisplayRef.current.trim()) {
      occurredRawRef.current = ''
      return
    }
    const parsed = parseStrictDisplayDate(raw)
    if (!parsed) {
      resetOccurredDateToToday('Ngày không tồn tại — đã đặt lại về hôm nay')
      return
    }
    setOccurredDate(toYmd(parsed))
  }

  function updateDebtEntry(key, field, value) {
    setDebtEntries((rows) => rows.map((row) => row.key === key ? { ...row, [field]: value } : row))
    setEntryErrors((prev) => {
      if (!prev[key]) return prev
      const fields = { ...prev[key] }
      if (field === 'lines') {
        delete fields.amount
        delete fields.note
      } else {
        delete fields[field]
      }
      return { ...prev, [key]: fields }
    })
  }

  async function onSubmit(e) {
    e.preventDefault()
    if (paid || loading) return

    const errors = validateForm(form, !isBatchEntry)
    const rowErrors = isBatchEntry ? validateDebtEntries(debtEntries) : {}
    setFieldErrors(errors)
    setEntryErrors(rowErrors)
    const firstRowError = Object.values(rowErrors)[0]
    const firstError = Object.values(errors)[0] || Object.values(firstRowError || {})[0]
    if (firstError) {
      const formElement = e.currentTarget
      toast.error(firstError)
      requestAnimationFrame(() => formElement.querySelector('[aria-invalid="true"], .field-invalid input, .field-invalid textarea')?.focus())
      return
    }

    setLoading(true)
    const parentName = encodeParentRef(
      form.debtType === 'COMPANY'
        ? form.parentRefType || 'COMPANY_OWNER'
        : form.parentRefType || '',
      form.parentName,
    )
    const customer = {
      debtType: form.debtType,
      customerName: form.customerName.trim(),
      parentName,
      pickerName: form.pickerName.trim(),
    }
    const productNote = form.productNote.trim()
    const payload = {
      ...customer,
      amount: Number(form.amount),
      productNote,
      occurredAt: toApiDateTime(form.occurredAt),
    }
    try {
      if (isBatchEntry && !isPosDebtFlow) {
        const debts = debtEntries.map((row) => ({ ...customer, ...debtEntryPayload(row) }))
        const clientRequestId = debtRequestIds.idFor(debts)
        const created = await api('/api/debts/batch', {
          method: 'POST',
          inlineErrors: true,
          body: JSON.stringify({ clientRequestId, debts }),
        })
        debtRequestIds.reset()
        toast.success(`Đã lưu ${created.count} khoản nợ`)
        bypassLeaveBlockRef.current = true
        navigate(`/customers/${created.customerId}`)
      } else if (isEdit) {
        const updated = await api(`/api/debts/${id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        })
        toast.success('Đã lưu thay đổi khoản nợ')
        bypassLeaveBlockRef.current = true
        navigate(updated?.customerId ? `/customers/${updated.customerId}` : '/')
      } else if (isPosDebtFlow) {
        const [invoiceRow, ...otherRows] = debtEntries
        const invoiceDebt = debtEntryPayload(invoiceRow, form.occurredAt.slice(11, 16) || '00:00')
        // unitId trên giỏ POS có thể cũ sau khi sửa hàng — khớp lại đơn vị hiện tại; không khớp thì báo lỗi
        // (không tự hạ về đơn vị cơ bản — sẽ sai giá và sai tồn).
        const saleItems = await Promise.all(
          posDraft.items.map(async (it) => {
            const productId = it.productId
            const qty = Number(it.qty) || 1
            const unitPrice = it.unitPrice
            const p = await api(`/api/products/${productId}`, { inlineErrors: true })
            const productUnitId = resolveSaleUnitId(p, {
              unitId: it.productUnitId,
              unitName: it.unitName,
              unitFactor: it.unitFactor,
              name: it.name,
            })
            return { productId, qty, productUnitId, variantId: it.variantId, unitPrice }
          }),
        )
        const salePayload = {
          items: saleItems,
          paymentMethod: 'DEBT',
          paidAmount: 0,
          discountAmount: Number(posDraft.discount) || 0,
          debtType: form.debtType,
          customerName: payload.customerName,
          parentName: payload.parentName,
          pickerName: payload.pickerName,
          note: posDraft.note || null,
          productNote: invoiceDebt.productNote,
          occurredAt: invoiceDebt.occurredAt,
          ...(otherRows.length > 0 && { additionalDebts: otherRows.map((row) => debtEntryPayload(row)) }),
        }
        await api('/api/sales', {
          method: 'POST',
          inlineErrors: true,
          body: JSON.stringify({ ...salePayload, clientRequestId: saleRequestIds.idFor(salePayload) }),
        })
        saleRequestIds.reset()
        clearPosInvoice(posDraft.invoiceKey)
        clearDebtFormDraft(posDraft.invoiceKey)
        clearPosPendingDebt()
        toast.success('Đã ghi nợ hóa đơn')
        bypassLeaveBlockRef.current = true
        navigate('/pos')
      }
    } catch (err) {
      const mapped = isBatchEntry ? { form: err.message || 'Không thể lưu các khoản nợ' } : mapApiErrorToFields(err.message)
      setFieldErrors(mapped)
      toast.error(err.message || (isEdit ? 'Lưu khoản nợ thất bại' : 'Tạo khoản nợ thất bại'))
    } finally {
      setLoading(false)
    }
  }

  async function reactivate(pin) {
    setLoading(true)
    try {
      await api(`/api/debts/${id}/unpay`, {
        method: 'POST',
        body: JSON.stringify({ pin }),
      })
      setConfirmReactivate(false)
      setPaid(false)
      toast.success('Đã mở lại còn nợ')
    } catch (err) {
      toast.error(err.message || 'Mở lại còn nợ thất bại')
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="panel form-page debt-form-page">
      <div className="form-page-head">
        <div className={`form-page-title-row${isEdit ? '' : ' debt-create-title-row'}`}>
          {isPosDebtFlow ? (
            <button type="button" className="form-back debt-back-to-invoice" onClick={backToPosInvoice}>
              ← Quay lại hóa đơn
            </button>
          ) : (
            <Link className="form-back" to="/">
              <span aria-hidden="true">←</span> Quay lại danh sách
            </Link>
          )}
          <h1>{isEdit ? 'Sửa khoản nợ' : 'Tạo khoản nợ'}</h1>
          {isEdit && (
            <span className={`status-badge ${paid ? 'status-paid' : 'status-unpaid'}`}>
              {paid ? 'Hết nợ' : 'Còn nợ'}
            </span>
          )}
        </div>
        {paid && (
          <p className="form-page-lead">
            Khoản này đã hết nợ. Muốn sửa lại thì bấm “Mở lại còn nợ” bên dưới.
          </p>
        )}
      </div>

      {paid && (
        <div className="notice notice-paid">
          <div>
            <p className="notice-title">Đã hết nợ</p>
            <p>Nếu đánh dấu nhầm, mở lại để chuyển về còn nợ (cần mã PIN).</p>
          </div>
          <button
            type="button"
            className="btn-edit"
            onClick={() => setConfirmReactivate(true)}
            disabled={loading}
          >
            Mở lại còn nợ
          </button>
        </div>
      )}

      <ConfirmDialog
        open={confirmReactivate}
        title="Xác nhận mở lại còn nợ"
        message="Nhập mã PIN để hủy trạng thái đã trả."
        confirmLabel="Mở lại còn nợ"
        requirePin
        danger
        busy={loading}
        onClose={() => setConfirmReactivate(false)}
        onConfirm={reactivate}
      />

      <ConfirmDialog
        open={confirmLeave}
        cardClassName="debt-leave-dialog"
        title={
          isPosDebtFlow ? 'Thoát ghi nợ?' : isEdit ? 'Thoát khi đang sửa khoản nợ?' : 'Thoát khi đang tạo khoản nợ?'
        }
        message={
          isPosDebtFlow
            ? `Bạn có chắc muốn thoát khỏi phần ghi nợ cho ${invoiceLeaveLabel} không? Phần đã nhập sẽ được giữ để tiếp tục sau.`
            : isEdit
              ? 'Bạn đang sửa dở khoản nợ này. Nếu thoát, các thay đổi chưa lưu sẽ mất. Bạn có muốn thoát không?'
              : 'Bạn đang tạo dở khoản nợ mới. Nếu thoát, thông tin đã nhập sẽ mất. Bạn có muốn thoát không?'
        }
        confirmLabel="Thoát"
        cancelLabel={isPosDebtFlow ? 'Ở lại' : isEdit ? 'Ở lại tiếp tục sửa' : 'Ở lại tiếp tục tạo'}
        danger
        onClose={stayOnDebtForm}
        onConfirm={confirmLeaveDebtForm}
      />

      {!typeChosen && !isEdit ? (
        <div className="debt-type-chooser">
          <button type="button" className="debt-type-card type-personal" onClick={() => chooseType('PERSONAL')}>
            <span className="debt-type-card-icon" aria-hidden>
              <User size={40} strokeWidth={1.75} />
            </span>
            <span className="debt-type-card-title">Cá nhân</span>
            <span className="debt-type-card-desc">
              Ghi nợ cho khách cá nhân — có tên người lấy hộ (con mua hộ mẹ, cháu mua hộ bà…).
            </span>
          </button>
          <button type="button" className="debt-type-card type-company" onClick={() => chooseType('COMPANY')}>
            <span className="debt-type-card-icon" aria-hidden>
              <Building2 size={40} strokeWidth={1.75} />
            </span>
            <span className="debt-type-card-title">Xưởng</span>
            <span className="debt-type-card-desc">
              Ghi nợ cho xưởng — có tên người lấy hàng.
            </span>
          </button>
          {fieldErrors.debtType && (
            <InlineError className="error" role="alert">
              {fieldErrors.debtType}
            </InlineError>
          )}
        </div>
      ) : (
        <form className="form-card" onSubmit={onSubmit} noValidate>
          {!isEdit && (
            <div className="debt-type-switch">
              <span className={`debt-type-badge ${isCompany ? 'type-company' : 'type-personal'}`}>
                {isCompany ? 'Xưởng' : 'Cá nhân'}
              </span>
              <button
                type="button"
                className="debt-change-type"
                disabled={paid}
                onClick={() => {
                  setForm({ ...empty, occurredAt: nowVietnamLocalInput() })
                  setEntryErrors({})
                  setFieldErrors({})
                }}
              >
                Đổi loại nợ
              </button>
            </div>
          )}

          {isEdit && (
            <div className="debt-type-switch">
              <label className="field inline-type">
                <span className="field-label">Loại nợ</span>
                <select
                  disabled={paid}
                  value={form.debtType}
                  onChange={(e) => update('debtType', e.target.value)}
                >
                  <option value="PERSONAL">Cá nhân</option>
                  <option value="COMPANY">Xưởng</option>
                </select>
              </label>
            </div>
          )}

          <div className="form-section">
            <h2 className="form-section-title">{isCompany ? 'Thông tin xưởng' : 'Thông tin khách'}</h2>
            <div className="form-grid debt-customer-grid">
              {!isBatchEntry && <div className={`field${fieldErrors.occurredAt ? ' field-invalid' : ''}`}>
                <span className="field-label">
                  Ngày lấy <span className="req">*</span>
                </span>
                <DatePicker
                  {...datePickerViProps}
                  selected={parseDateTimeLocal(form.occurredAt)}
                  onChange={(date) => {
                    acceptValidDateChange(date, (valid) => {
                      occurredDirtyRef.current = false
                      if (keepOccurredErrorRef.current) {
                        keepOccurredErrorRef.current = false
                        setOccurredDate(toYmd(valid), { clearError: false })
                        return
                      }
                      setOccurredDate(toYmd(valid))
                    })
                  }}
                  onChangeRaw={onOccurredAtChangeRaw}
                  onFocus={onOccurredAtFocus}
                  onBlur={onOccurredAtBlur}
                  placeholderText="dd/MM/yyyy"
                  disabled={paid}
                  showMonthDropdown
                  showYearDropdown
                  dropdownMode="select"
                  calendarClassName="debt-date-calendar"
                  popperClassName="debt-date-popper"
                  popperPlacement="bottom-start"
                  showPopperArrow={false}
                  className={`datepicker-input${fieldErrors.occurredAt ? ' input-invalid' : ''}`}
                />
                {fieldErrors.occurredAt && (
                  <InlineError as="span" className="field-error" role="alert">
                    {fieldErrors.occurredAt}
                  </InlineError>
                )}
              </div>}

              <label className={`field${fieldErrors.customerName ? ' field-invalid' : ''}`}>
                <span className="field-label">
                  {isCompany ? 'Tên xưởng' : 'Tên khách hàng'} <span className="req">*</span>
                </span>
                <div className="debt-filter-suggest-wrap" ref={nameSuggestRef}>
                  <input
                    disabled={paid}
                    maxLength={80}
                    value={form.customerName}
                    onChange={(e) => update('customerName', e.target.value)}
                    onFocus={() => {
                      if (suggestions.length > 0 || form.customerName.trim().length >= 1) {
                        setShowSuggest(true)
                      }
                    }}
                    placeholder={isCompany ? 'Ví dụ: Xưởng ABC' : 'Ví dụ: Nguyễn Văn An'}
                    autoComplete="off"
                    aria-autocomplete="list"
                    aria-expanded={showSuggest}
                    aria-invalid={Boolean(fieldErrors.customerName)}
                  />
                  {showSuggest && (suggestLoading || suggestions.length > 0 || form.customerName.trim()) && (
                    <ul className="summary-suggest-list" role="listbox">
                      {suggestLoading && <li className="summary-suggest-empty">Đang tìm…</li>}
                      {!suggestLoading && suggestions.length === 0 && (
                        <li className="summary-suggest-empty">Không có gợi ý</li>
                      )}
                      {!suggestLoading &&
                        suggestions.map((c) => (
                          <li key={c.id} role="option">
                            <button
                              type="button"
                              className="summary-suggest-item"
                              onClick={() => pickCustomerSuggestion(c)}
                            >
                              <span className="summary-suggest-name">
                                {formatCustomerDisplayName(c.name, c.parentName, c.company)}
                              </span>
                              <span
                                className={`summary-suggest-balance ${Number(c.balance) > 0 ? 'balance-unpaid' : 'balance-paid'}`}
                              >
                                {formatMoney(c.balance)}
                              </span>
                            </button>
                          </li>
                        ))}
                    </ul>
                  )}
                </div>
                {fieldErrors.customerName && (
                  <InlineError as="span" className="field-error" role="alert">
                    {fieldErrors.customerName}
                  </InlineError>
                )}
              </label>

              <label className={`field${fieldErrors.pickerName ? ' field-invalid' : ''}`}>
                <span className="field-label">
                  {isCompany ? 'Tên khách hàng lấy' : 'Tên người lấy'} <span className="req">*</span>
                </span>
                <input
                  disabled={paid}
                  maxLength={80}
                  value={form.pickerName}
                  onChange={(e) => update('pickerName', e.target.value)}
                  placeholder={
                    isCompany
                      ? 'Ví dụ: Anh Minh — nhân viên lấy hàng'
                      : 'Ví dụ: Con An mua hộ mẹ'
                  }
                  aria-invalid={Boolean(fieldErrors.pickerName)}
                />
                {fieldErrors.pickerName && (
                  <InlineError as="span" className="field-error" role="alert">
                    {fieldErrors.pickerName}
                  </InlineError>
                )}
              </label>

              {typeChosen && (
                <div className={`field debt-parent-ref-field${fieldErrors.parentName ? ' field-invalid' : ''}`}>
                  <label className="field-label" htmlFor="debt-parent-ref">
                    {isCompany ? 'Vai trò người lấy' : 'Lựa chọn quan hệ / xưởng'}
                  </label>
                  <select
                    id="debt-parent-ref"
                    className={isCompany ? undefined : 'debt-personal-ref-select'}
                    value={form.parentRefType}
                    disabled={paid}
                    aria-invalid={Boolean(fieldErrors.parentName)}
                    onChange={(event) => {
                      const value = event.target.value
                      update('parentRefType', value)
                      update('parentName', stripParentRefNameInput(value, form.parentName))
                    }}
                  >
                    {hasLegacyRelation && (
                      <option value={form.parentRefType} hidden>{parentRefMeta(form.parentRefType).label}</option>
                    )}
                    {(isCompany ? COMPANY_REF_TYPES : PERSONAL_RELATION_OPTIONS).map(({ value, label }) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                  {!isCompany && (
                    <input
                      className="parent-ref-name"
                      disabled={paid}
                      maxLength={parentRefNameMaxLength(form.parentRefType || '')}
                      value={form.parentName}
                      onChange={(e) => update('parentName', e.target.value)}
                      onBlur={() => {
                        const cleaned = stripParentRefNameInput(
                          form.parentRefType || '',
                          form.parentName,
                        )
                        if (cleaned !== form.parentName) update('parentName', cleaned)
                      }}
                      placeholder={parentRefPlaceholder(form.parentRefType || '')}
                      aria-label="Tên người thân hoặc xưởng"
                      aria-invalid={Boolean(fieldErrors.parentName)}
                    />
                  )}
                  {fieldErrors.parentName ? (
                    <InlineError as="span" className="field-error" role="alert">
                      {fieldErrors.parentName}
                    </InlineError>
                  ) : isCompany && (
                    <span className="field-hint">Chọn chủ xưởng hoặc nhân viên xưởng</span>
                  )}
                </div>
              )}
            </div>
          </div>

          {isBatchEntry ? (
            <DebtEntryRows rows={debtEntries} errors={entryErrors} loading={loading} invoiceTitle={isPosDebtFlow ? invoiceLeaveLabel : undefined}
              onChange={updateDebtEntry}
              onRemoveInvoiceLine={removeInvoiceLine}
              onAdd={() => setDebtEntries((rows) => [...rows, newDebtEntry(rows.at(-1)?.date)])}
              onRemove={(key) => setDebtEntries((rows) => rows.length === 1
                ? [newDebtEntry()]
                : rows.filter((row) => row.key !== key))}
            />
          ) : <div className="form-section">
            <h2 className="form-section-title">Số tiền & hàng hóa</h2>
            <div className="form-grid">
              <label className={`field field-amount full${fieldErrors.amount ? ' field-invalid' : ''}`}>
                <span className="field-label">
                  Số tiền nợ <span className="req">*</span>
                </span>
                <MoneyInput
                  disabled={paid}
                  value={form.amount}
                  // Tối đa 10.000.000 đ → 8 chữ số
                  maxDigits={8}
                  onValueChange={(digits) => update('amount', digits)}
                  placeholder="Ví dụ: 50,000 đ"
                  className={`amount-input${fieldErrors.amount ? ' input-invalid' : ''}`}
                  aria-invalid={Boolean(fieldErrors.amount)}
                />
                {fieldErrors.amount && (
                  <InlineError as="span" className="field-error" role="alert">
                    {fieldErrors.amount}
                  </InlineError>
                )}
              </label>
              <label className={`field full${fieldErrors.productNote ? ' field-invalid' : ''}`}>
                <span className="field-label">Ghi chú sản phẩm</span>
                <textarea
                  rows={Math.min(8, Math.max(3, (form.productNote || '').split('\n').length + 1))}
                  disabled={paid}
                  maxLength={2000}
                  value={form.productNote}
                  onChange={(e) => update('productNote', e.target.value)}
                  placeholder={"Ví dụ:\n-kẹo x1\n-bánh quy x2"}
                  aria-invalid={Boolean(fieldErrors.productNote)}
                  style={{ whiteSpace: 'pre-wrap' }}
                />
                {fieldErrors.productNote ? (
                  <InlineError as="span" className="field-error" role="alert">
                    {fieldErrors.productNote}
                  </InlineError>
                ) : (
                  <span className="field-hint">{form.productNote.length}/2000 ký tự</span>
                )}
              </label>
            </div>
          </div>}

          {fieldErrors.form && (
            <InlineError className="error form-error" role="alert">
              {fieldErrors.form}
            </InlineError>
          )}

          <div className="form-actions">
            {isBatchEntry && (
              <span className="debt-entry-total">Tổng tiền <strong>{formatMoney(totalDebtAmount)}</strong></span>
            )}
            <div className="debt-action-buttons">
              <button type="button" className="btn-cancel btn-lg" onClick={cancelDebtForm}>
                Hủy
              </button>
              <button type="submit" className="btn-lg" disabled={loading || paid}>
                {loading
                  ? 'Đang lưu…'
                  : isEdit
                    ? 'Lưu thay đổi'
                    : 'Lưu khoản nợ'}
              </button>
            </div>
          </div>
        </form>
      )}
    </section>
  )
}
