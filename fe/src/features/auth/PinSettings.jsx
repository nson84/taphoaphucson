import { useToast } from '../../shared/ToastContext'
import { useEffect, useState } from 'react'
import { api } from '../../shared/api'
import InlineError from '../../shared/InlineError'

const webPreview = import.meta.env.DEV && import.meta.env.MODE === 'pos-preview'

export default function PinSettings() {
  const toast = useToast()
  const [currentPin, setCurrentPin] = useState('')
  const [password, setPassword] = useState('')
  const [pinConfigured, setPinConfigured] = useState(webPreview ? null : true)
  const [newPin, setNewPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!webPreview) return undefined
    let active = true
    api('/api/profile/pin').then((configured) => {
      if (active) setPinConfigured(configured)
    }).catch((err) => {
      if (active) setError(err.message)
    })
    return () => { active = false }
  }, [])

  async function onSubmitPin(e) {
    e.preventDefault()
    if (pinConfigured === null) return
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
      await api('/api/profile/pin', pinConfigured ? {
        method: 'PUT',
        body: JSON.stringify({ currentPin, newPin }),
      } : {
        method: 'POST',
        body: JSON.stringify({ password, pin: newPin }),
      })
      const message = pinConfigured ? 'Đã cập nhật mã PIN' : 'Đã đặt mã PIN'
      setSuccess(message)
      toast.success(message)
      setPinConfigured(true)
      setCurrentPin('')
      setPassword('')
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
          {pinConfigured === null && !error && <p className="muted">Đang kiểm tra mã PIN…</p>}
          {pinConfigured !== null && (
          <div className="form-grid">
            {pinConfigured ? <label className="field full">
              <span className="field-label">PIN hiện tại</span>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                required
                value={currentPin}
                onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
                placeholder="Nhập PIN hiện tại"
              />
            </label> : (
              <label className="field full">
                <span className="field-label">Mật khẩu đăng nhập</span>
                <input type="password" autoComplete="current-password" required value={password}
                  onChange={(e) => setPassword(e.target.value)} />
              </label>
            )}
            <label className="field">
              <span className="field-label">PIN mới</span>
              <input
                type="password"
                inputMode="numeric"
                required
                name="newPin"
                autoComplete="new-password"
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
                autoComplete="new-password"
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
                placeholder="Nhập lại PIN mới"
              />
            </label>
          </div>
          )}
          <div className="form-actions">
            <button type="submit" className="btn-lg" disabled={loading || pinConfigured === null}>
              {loading ? 'Đang lưu...' : 'Lưu mã PIN'}
            </button>
          </div>
        </div>
      </form>

      {error && <InlineError className="error">{error}</InlineError>}
      {success && <p className="success">{success}</p>}
    </>
  )
}
