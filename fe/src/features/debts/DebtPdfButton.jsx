import { useState } from 'react'
import { FileText } from 'lucide-react'
import { api } from '../../shared/api'
import { useToast } from '../../shared/ToastContext'

export default function DebtPdfButton({ customer, paid = false }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const label = customer ? 'In PDF' : 'In PDF toàn bộ'

  async function exportPdf() {
    if (busy) return
    setBusy(true)
    try {
      const path = customer ? `/api/customers/${customer.id}/debts` : '/api/debts'
      const fetchPage = (page) => api(
        `${path}?page=${page}&size=100&sort=dateDesc${customer ? `&paid=${paid}` : ''}`,
      )
      const first = await fetchPage(0)
      const debts = [...first.content]
      const listChanged = () => new Error('Danh sách nợ đã thay đổi trong lúc tạo PDF. Vui lòng thử lại.')
      for (let page = 1; page < first.totalPages; page += 1) {
        const result = await fetchPage(page)
        if (result.totalElements !== first.totalElements) throw listChanged()
        debts.push(...result.content)
      }
      if (debts.length !== first.totalElements || new Set(debts.map((debt) => debt.id)).size !== debts.length) {
        throw listChanged()
      }
      const { downloadDebtPdf } = await import('./debtPdf')
      await downloadDebtPdf({ debts, customer, paid })
    } catch (error) {
      toast.error(error.message || 'Không thể tạo PDF công nợ.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      type="button"
      className="btn"
      title="Tải bản PDF khổ A4 để in"
      disabled={busy}
      onClick={exportPdf}
    >
      <FileText size={16} strokeWidth={2.25} aria-hidden />
      {busy ? 'Đang tạo PDF…' : label}
    </button>
  )
}
