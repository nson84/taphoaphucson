import { useEffect, useRef, useState } from 'react'
import { api } from '../../shared/api'
import ConfirmDialog from '../../shared/ConfirmDialog'
import InlineError from '../../shared/InlineError'
import { useToast } from '../../shared/ToastContext'

const endpoint = '/api/settings/bank-qr'

export default function BankQrSettings() {
  const toast = useToast()
  const imageInput = useRef(null)
  const [form, setForm] = useState(null)
  const [file, setFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [removeImage, setRemoveImage] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let current = true
    api(endpoint)
      .then((data) => { if (current) setForm(data) })
      .catch((err) => { if (current) setError(err.message) })
    return () => { current = false }
  }, [])

  useEffect(() => {
    if (!file) {
      setPreviewUrl('')
      return undefined
    }
    const url = URL.createObjectURL(file)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  function selectImage(event) {
    const image = event.target.files?.[0]
    event.target.value = ''
    if (!image) return
    if (image.size > 5 * 1024 * 1024) {
      setError('Ảnh QR tối đa 5 MB')
      return
    }
    setFile(image)
    setRemoveImage(false)
    setForm((value) => ({ ...value, enabled: true }))
    setError('')
  }

  async function save(pin) {
    if (busy) return
    setBusy(true)
    try {
      const config = JSON.stringify({ enabled: form.enabled, pin, removeImage })
      let body = config
      if (file) {
        body = new FormData()
        body.append('config', config)
        body.append('file', file)
      }
      setForm(await api(endpoint, { method: 'PUT', body }))
      setFile(null)
      setRemoveImage(false)
      setConfirm(false)
      toast.success('Đã lưu cấu hình QR chuyển khoản')
    } finally {
      setBusy(false)
    }
  }

  const imageUrl = previewUrl || (!removeImage && form?.imageUrl)

  return (
    <div className="form-card">
      <form className="form-section bank-qr-settings" onSubmit={(event) => { event.preventDefault(); setConfirm(true) }}>
        <h2 className="form-section-title">QR chuyển khoản</h2>
        {error && <InlineError className="error" clear={form ? setError : undefined}>{error}</InlineError>}
        {form && (
          <>
            <label className="inventory-toggle">
              <input type="checkbox" className="round-checkbox" checked={form.enabled}
                onChange={(e) => setForm({ ...form, enabled: e.target.checked })} />
              <span>Bật QR chuyển khoản</span>
            </label>
            <div className="bank-qr-settings-media">
              {imageUrl && <img className="bank-qr-preview" src={imageUrl} alt="Xem trước ảnh QR chuyển khoản" />}
              <div className="bank-qr-settings-controls">
                <h3>Ảnh VietQR nhận tiền</h3>
                <p className="muted" id="bank-qr-file-hint">JPG, PNG hoặc WebP, tối đa 5 MB.</p>
                <div className="bank-qr-image-actions">
                  <input ref={imageInput} type="file" accept="image/png,image/jpeg,image/webp" onChange={selectImage} hidden />
                  <button type="button" className="btn" aria-describedby="bank-qr-file-hint" onClick={() => imageInput.current.click()}>
                    {imageUrl ? 'Đổi ảnh QR' : 'Chọn ảnh QR'}
                  </button>
                  {imageUrl && (
                    <button type="button" className="btn btn-cancel" onClick={() => {
                      setFile(null)
                      setRemoveImage(true)
                      setForm({ ...form, enabled: false })
                    }}>Bỏ ảnh QR</button>
                  )}
                </div>
              </div>
            </div>
            <p className="muted bank-qr-payment-hint">Khi khách quét mã lúc thanh toán, ứng dụng ngân hàng điền sẵn tài khoản nhận tiền, số tiền và nội dung theo tên khách.</p>
            <div className="form-actions"><button type="submit" className="btn" disabled={busy}>Lưu cấu hình QR</button></div>
          </>
        )}
      </form>
      {confirm && <ConfirmDialog open title="Xác nhận cấu hình QR" message="Nhập mã PIN để lưu cấu hình nhận chuyển khoản."
        confirmLabel="Lưu cấu hình QR" requirePin busy={busy} onConfirm={save}
        onClose={() => { if (!busy) setConfirm(false) }} />}
    </div>
  )
}
