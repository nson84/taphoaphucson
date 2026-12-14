import { useToast } from '../../shared/ToastContext'
import { useEffect, useState } from 'react'
import { api } from '../../shared/api'
import InlineError from '../../shared/InlineError'

export default function InventorySettings() {
  const toast = useToast()
  const [invEnabled, setInvEnabled] = useState(true)
  const [invThreshold, setInvThreshold] = useState('10')
  const [invBusy, setInvBusy] = useState(false)
  const [invError, setInvError] = useState('')
  const [invSuccess, setInvSuccess] = useState('')
  const [invCount, setInvCount] = useState(0)

  useEffect(() => {
    api('/api/settings/inventory')
      .then((d) => {
        setInvEnabled(Boolean(d.enabled))
        setInvThreshold(String(d.threshold ?? 10))
        setInvCount(Number(d.lowStockCount) || 0)
      })
      .catch(() => {})
  }, [])

  async function onSaveInventory(e) {
    e.preventDefault()
    setInvError('')
    setInvSuccess('')
    const threshold = Number(invThreshold)
    if (!Number.isFinite(threshold) || threshold < 1 || threshold > 9999) {
      setInvError('Ngưỡng tồn kho phải từ 1 đến 9999')
      e.currentTarget.elements.threshold.focus()
      toast.error('Ngưỡng tồn kho phải từ 1 đến 9999')
      return
    }
    setInvBusy(true)
    try {
      const d = await api('/api/settings/inventory', {
        method: 'PUT',
        body: JSON.stringify({ enabled: invEnabled, threshold }),
      })
      setInvEnabled(Boolean(d.enabled))
      setInvThreshold(String(d.threshold))
      setInvCount(Number(d.lowStockCount) || 0)
      setInvSuccess('Đã lưu cảnh báo tồn kho')
      toast.success('Đã lưu cảnh báo tồn kho')
    } catch (err) {
      setInvError(err.message)
      toast.error(err.message)
    } finally {
      setInvBusy(false)
    }
  }

  return (
    <form className="form-card" onSubmit={onSaveInventory}>
      <div className="form-section">
        <h2 className="form-section-title">Cảnh báo tồn kho</h2>
        <p className="muted" style={{ marginTop: 0 }}>
          Hiện icon trên mục Hàng hóa khi còn hàng nhưng dưới ngưỡng đã chọn. Tồn = 0 hoặc âm vẫn bán bình
          thường; tắt cảnh báo nếu cửa hàng không theo dõi tồn kho.
        </p>
        <div className="form-grid">
          <label className="inventory-toggle full">
            <input
              type="checkbox"
              className="round-checkbox"
              checked={invEnabled}
              onChange={(e) => setInvEnabled(e.target.checked)}
            />
            <span>Bật thông báo tồn thấp</span>
          </label>
          <label className="field">
            <span className="field-label">Cảnh báo khi còn dưới (đơn vị cơ bản)</span>
            <input
              type="number"
              min={1}
              max={9999}
              required
              name="threshold"
                value={invThreshold}
              onChange={(e) => setInvThreshold(e.target.value.replace(/\D/g, '').slice(0, 4))}
            />
          </label>
          <p className="muted field full" style={{ margin: 0 }}>
            Hiện đang có <strong>{invCount}</strong> hàng trong ngưỡng cảnh báo.
          </p>
        </div>
        <div className="form-actions">
          <button type="submit" className="btn-lg" disabled={invBusy}>
            {invBusy ? 'Đang lưu…' : 'Lưu cảnh báo tồn kho'}
          </button>
        </div>
        {invError && <InlineError className="error">{invError}</InlineError>}
        {invSuccess && <p className="success">{invSuccess}</p>}
      </div>
    </form>
  )
}
