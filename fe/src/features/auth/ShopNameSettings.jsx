import { useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { api } from '../../shared/api'
import InlineError from '../../shared/InlineError'

export default function ShopNameSettings() {
  const { shopName, shopNameError, setShopName } = useOutletContext()
  const [draft, setDraft] = useState(null)
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const name = draft ?? shopName ?? ''
  const loading = shopName === null && !shopNameError

  async function onSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setFeedback(null)
    try {
      const savedName = await api('/api/settings/shop-name', {
        method: 'PUT',
        body: JSON.stringify({ name }),
      })
      setShopName(savedName)
      setDraft(null)
      setFeedback({ text: 'Đã lưu tên cửa hàng' })
    } catch (error) {
      setFeedback({ error: true, text: error.message })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="form-card" onSubmit={onSubmit}>
      <div className="form-section">
        <h2 className="form-section-title">Tên cửa hàng</h2>
        <label className="field">
          <span className="field-label">Tên hiển thị trên thanh trên cùng</span>
          <input
            name="shopName"
            value={name}
            onChange={(event) => {
              setDraft(event.target.value)
              setFeedback(null)
            }}
            maxLength={80}
            disabled={loading || saving}
            placeholder={loading ? 'Đang tải…' : 'Nhập tên cửa hàng'}
            required
          />
        </label>
        {shopName === null && shopNameError && <InlineError className="error" role="alert">{shopNameError}</InlineError>}
        {feedback?.error && <InlineError className="error" role="alert">{feedback.text}</InlineError>}
        {feedback && !feedback.error && <p className="success" role="status">{feedback.text}</p>}
        <div className="form-actions">
          <button type="submit" className="btn-lg" disabled={loading || saving || !name.trim()}>
            {saving ? 'Đang lưu…' : 'Lưu tên cửa hàng'}
          </button>
        </div>
      </div>
    </form>
  )
}
