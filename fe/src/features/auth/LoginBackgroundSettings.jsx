import { useState } from 'react'
import defaultBackground from '../../assets/login-mountain-lake.png'
import { saveLoginBackground, useBackgroundUrl, useLoginBackground } from './loginBackground'
import InlineError from '../../shared/InlineError'
import './LoginPage.css'

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp']
const MAX_IMAGE_SIZE = 12 * 1024 * 1024

export default function LoginBackgroundSettings() {
  const { image, setImage, loading, readError } = useLoginBackground()
  const [draft, setDraft] = useState(null)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const previewUrl = useBackgroundUrl(draft ?? image) ?? defaultBackground

  async function chooseImage(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setFeedback(null)
    if (!IMAGE_TYPES.includes(file.type) || file.size > MAX_IMAGE_SIZE) {
      setFeedback({ error: true, text: 'Chọn ảnh PNG, JPG hoặc WebP tối đa 12 MB.' })
      return
    }

    setBusy(true)
    try {
      const bitmap = await createImageBitmap(file)
      bitmap.close()
      setDraft(file)
    } catch {
      setFeedback({ error: true, text: 'Không mở được ảnh đã chọn.' })
    } finally {
      setBusy(false)
    }
  }

  async function updateBackground(next) {
    setBusy(true)
    setFeedback(null)
    try {
      await saveLoginBackground(next)
      setImage(next)
      setDraft(null)
      setFeedback({ text: next ? 'Đã lưu ảnh nền đăng nhập.' : 'Đã dùng lại ảnh nền mặc định.' })
    } catch {
      setFeedback({ error: true, text: 'Không lưu được ảnh nền trên thiết bị này.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="form-card" onSubmit={(event) => {
      event.preventDefault()
      if (draft && !busy && !loading) updateBackground(draft)
    }}>
      <div className="form-section">
        <h2 className="form-section-title">Ảnh nền đăng nhập</h2>
        <label className="field">
          <span className="field-label">Chọn ảnh nền</span>
          <input className="login-background-file" type="file" accept={IMAGE_TYPES.join(',')} onChange={chooseImage} disabled={loading || busy} />
        </label>
        <p className="muted">Ảnh PNG, JPG hoặc WebP tối đa 12 MB. Ảnh được lưu trên trình duyệt hoặc ứng dụng này.</p>
        <img className="login-background-preview" src={previewUrl} alt="Xem trước ảnh nền đăng nhập" />
        {readError && <InlineError className="error" role="alert">Không đọc được ảnh nền đã lưu.</InlineError>}
        {feedback?.error && <InlineError className="error" role="alert">{feedback.text}</InlineError>}
        {feedback && !feedback.error && <p className="success" role="status">{feedback.text}</p>}
        <div className="form-actions">
          <button type="button" className="ghost" disabled={loading || busy || (!image && !draft)} onClick={() => updateBackground(null)}>
            Dùng ảnh mặc định
          </button>
          <button type="submit" disabled={loading || busy || !draft}>Lưu ảnh nền</button>
        </div>
      </div>
    </form>
  )
}
