import { useToast } from '../../shared/ToastContext'
import { useState } from 'react'
import { api } from '../../shared/api'

export default function PinSettings() {
  const toast = useToast()
  const [currentPin, setCurrentPin] = useState('')
  const [newPin, setNewPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)

  async function onSubmitPin(e) {
    e.preventDefault()
    setError('')
    setSuccess('')
    if (!/^\d{4,8}$/.test(newPin)) {
      setError('PIN mới phải gồm 4-8 chữ số')
      e.currentTarget.elements.newPin.focus()
      toast.error('PIN mới phải gồm 4-8 chữ số')
      return
    }
    if (newPin !== confirmPin) {
      setError('PIN xác nhận không khớp')
      e.currentTarget.elements.confirmPin.focus()
      toast.error('PIN xác nhận không khớp')
      return
    }
    setLoading(true)
    try {
      await api('/api/profile/pin', {
        method: 'PUT',
        body: JSON.stringify({ currentPin, newPin }),
      })
      setSuccess('Đã cập nhật mã PIN')
      toast.success('Đã cập nhật mã PIN')
      setCurrentPin('')
      setNewPin('')
      setConfirmPin('')
    } catch (err) {
      setError(err.message)
      toast.error(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <form className="form-card" onSubmit={onSubmitPin}>
        <div className="form-section">
          <h2 className="form-section-title">Mã PIN</h2>
          <div className="form-grid">
            <label className="field full">
              <span className="field-label">PIN hiện tại</span>
              <input
                type="password"
                inputMode="numeric"
                required
                value={currentPin}
                onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
                placeholder="Nhập PIN hiện tại"
              />
            </label>
            <label className="field">
              <span className="field-label">PIN mới</span>
              <input
                type="password"
                inputMode="numeric"
                required
                name="newPin"
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
                placeholder="4-8 chữ số"
              />
            </label>
            <label className="field">
              <span className="field-label">Xác nhận PIN mới</span>
              <input
                type="password"
                inputMode="numeric"
                required
                name="confirmPin"
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
                placeholder="Nhập lại PIN mới"
              />
            </label>
          </div>
          <div className="form-actions">
            <button type="submit" className="btn-lg" disabled={loading}>
              {loading ? 'Đang lưu...' : 'Lưu mã PIN'}
            </button>
          </div>
        </div>
      </form>

      {error && <p className="error">{error}</p>}
      {success && <p className="success">{success}</p>}
    </>
  )
}
