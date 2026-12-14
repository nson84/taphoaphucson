// From Uiverse.io by Yaya12085 - https://uiverse.io/Yaya12085/old-lionfish-77
// MIT License, Copyright (c) Custyyyy, TCdesign-dev (Custyyyy), Yaya12085 (Yaya Mohamed)

import { useState } from 'react'
import { FileSpreadsheet } from 'lucide-react'
import { useToast } from '../../shared/ToastContext'
import './ProductPdfButton.css'

export default function ProductPdfButton() {
  const toast = useToast()
  const [busy, setBusy] = useState(false)

  async function exportPdf() {
    setBusy(true)
    try {
      const { downloadProductPdf } = await import('./productPdf')
      await downloadProductPdf()
    } catch (error) {
      toast.error(error.message || 'Không thể tải danh sách hàng hóa.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      type="button"
      className="product-pdf-button"
      onClick={exportPdf}
      disabled={busy}
      aria-label={busy ? 'Đang tạo PDF danh sách hàng hóa' : 'Tải PDF toàn bộ hàng hóa'}
    >
      <FileSpreadsheet size={25} strokeWidth={2} aria-hidden="true" />
      <span>{busy ? 'Đang tạo…' : 'Tải PDF'}</span>
    </button>
  )
}
