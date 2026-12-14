import { useToast } from '../../shared/ToastContext'
import { useState } from 'react'
import { api } from '../../shared/api'
import InlineError from '../../shared/InlineError'

export default function ChangePasswordForm() {
  const toast = useToast()
  const [message, setMessage] = useState(null)
  const [loading, setLoading] = useState(false)

  async function onSubmit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const { currentPassword, newPassword, confirmation } = Object.fromEntries(new FormData(form))
    if (newPassword !== confirmation) {
      setMessage({ error: true, text: 'Mật khẩu xác nhận không khớp' })
      form.elements.confirmation.focus()
      toast.error('Mật khẩu xác nhận không khớp')
      return
    }
    setMessage(null)
    setLoading(true)
    try {
      const result = await api('/api/profile/password', {
        method: 'PUT',
        body: JSON.stringify({ currentPassword, newPassword }),
        inlineErrors: true,
      })
      form.reset()
      setMessage({ text: result.message })
      toast.success(result.message)
    } catch (error) {
      setMessage({ error: true, text: error.message })
      toast.error(error.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <form className="form-card" onSubmit={onSubmit}>
      <div className="form-section">
        <h2 className="form-section-title">Đổi mật khẩu</h2>
        <div className="form-grid">
          <label className="field full">
            <span className="field-label">Mật khẩu hiện tại</span>
            <input name="currentPassword" type="password" autoComplete="current-password" required />
          </label>
          <label className="field">
            <span className="field-label">Mật khẩu mới</span>
            <input name="newPassword" type="password" autoComplete="new-password" minLength={6} required />
          </label>
          <label className="field">
            <span className="field-label">Xác nhận mật khẩu mới</span>
            <input name="confirmation" type="password" autoComplete="new-password" minLength={6} required />
          </label>
        </div>
        {message?.error && <InlineError className="error" role="alert">{message.text}</InlineError>}
        {message && !message.error && <p className="success" role="status">{message.text}</p>}
        <div className="form-actions">
          <button type="submit" className="btn-lg" disabled={loading}>
            {loading ? 'Đang lưu…' : 'Lưu mật khẩu'}
          </button>
        </div>
      </div>
    </form>
  )
}
