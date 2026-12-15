import { useEffect, useState } from 'react'
import { api } from '../../shared/api'
import { ToastViewport, useToast } from '../../shared/ToastContext'
import InlineError from '../../shared/InlineError'

export default function R2BackupSettings({ children, onSaved }) {
  const toast = useToast()
  const [configured, setConfigured] = useState(null)
  const [saved, setSaved] = useState(null)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [testing, setTesting] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    api('/api/settings/backup/r2')
      .then((settings) => {
        setSaved(settings)
        setConfigured(settings.configured)
      })
      .catch((err) => setError(err?.message || String(err)))
  }, [])

  async function testConnection() {
    if (testing) return
    setTesting(true)
    const pending = toast.notify('Đang kiểm tra kết nối Cloudflare R2…', 'info', 0)
    setMessage('')
    setError('')
    try {
      await api('/api/settings/backup/r2/test', { method: 'POST' })
      const result = 'Đã kết nối Cloudflare R2 và kiểm tra quyền liệt kê.'
      setMessage(result)
      toast.success(result)
    } catch (err) {
      setError(err?.message || String(err))
      toast.error(err?.message || String(err))
    } finally {
      toast.dismiss(pending)
      setTesting(false)
    }
  }

  async function save(event) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const fields = new FormData(form)
    setBusy(true)
    setMessage('')
    setError('')
    try {
      const endpoint = fields.get('endpoint').trim()
      const account = endpoint.match(/^https:\/\/([0-9a-f]{32})\.r2\.cloudflarestorage\.com\/?$/i)?.[1]
      if (!account) {
        form.elements.endpoint.focus()
        throw new Error('Nhập S3 API endpoint dạng https://<account-id>.r2.cloudflarestorage.com.')
      }
      const key = fields.get('accessKeyId').trim()
      const secret = fields.get('secretAccessKey').trim()
      if (!secret && (saved?.account !== account.toLowerCase() || saved?.accessKeyId !== key)) {
        form.elements.secretAccessKey.focus()
        throw new Error('Nhập Secret Access Key khi cấu hình lần đầu hoặc đổi khóa truy cập.')
      }
      const request = {
        credentials: {
          account: account.toLowerCase(),
          bucket: fields.get('bucket').trim(),
          accessKeyId: fields.get('accessKeyId').trim(),
          secretAccessKey: fields.get('secretAccessKey').trim(),
        },
      }
      await api('/api/settings/backup/r2', { method: 'PUT', body: JSON.stringify(request) })
      setMessage('Đã lưu cấu hình. Bấm Kiểm tra kết nối để xác minh quyền liệt kê trên R2.')
      setSaved({ configured: true, account: request.credentials.account, bucket: request.credentials.bucket, accessKeyId: request.credentials.accessKeyId })
      form.reset()
      setConfigured(true)
      setEditing(false)
      toast.success('Đã lưu cấu hình Cloudflare R2.')
      await onSaved?.()
    } catch (err) {
      setError(err?.message || String(err))
      toast.error(err?.message || String(err))
    } finally {
      fields.delete('secretAccessKey')
      const secretInput = form.elements.namedItem('secretAccessKey')
      if (secretInput) secretInput.value = ''
      setBusy(false)
    }
  }

  return (
    <section className="form-section">
      <h2 className="form-section-title">Cấu hình Cloudflare R2</h2>
      <div className="backup-r2-status">
        <p role="status">
          {configured === null && (error ? 'Chưa đọc được cấu hình R2.' : 'Đang đọc cấu hình R2…')}
          {configured === true && (saved?.bucket ? `R2 đã lưu cấu hình: ${saved.bucket}` : 'Đã lưu cấu hình R2.')}
          {configured === false && 'Chưa cấu hình R2.'}
        </p>
        <div className="actions">
          <button type="button" className="ghost" disabled={busy || testing || (configured === null && !error)} onClick={() => { setError(''); setEditing(true) }} aria-haspopup="dialog">
            Cấu hình R2
          </button>
          {children}
          {configured && (
            <button type="button" disabled={busy || testing} onClick={testConnection}>
              {testing ? 'Đang kiểm tra…' : 'Kiểm tra kết nối'}
            </button>
          )}
        </div>
      </div>
      {editing && (
        <R2ConfigDialog onClose={() => { setError(''); setEditing(false) }} busy={busy}>
        <form className="backup-r2-form" onSubmit={save} autoComplete="off">
          <h3 id="r2-config-title">Kết nối Cloudflare R2</h3>
          <fieldset className="form-grid backup-r2-fields" disabled={busy}>
            <label className="field">
              <span className="field-label">S3 API endpoint</span>
              <input name="endpoint" type="url" required maxLength={100} defaultValue={saved?.account ? `https://${saved.account}.r2.cloudflarestorage.com` : ''} placeholder="https://<account-id>.r2.cloudflarestorage.com" />
            </label>
            <label className="field">
              <span className="field-label">Bucket</span>
              <input name="bucket" required maxLength={63} pattern="[a-z0-9][a-z0-9\-]{1,61}[a-z0-9]" defaultValue={saved?.bucket || 'phuc-son'} placeholder="phuc-son" />
            </label>
            <label className="field">
              <span className="field-label">Access Key ID</span>
              <input name="accessKeyId" required maxLength={128} pattern="[a-zA-Z0-9]{16,128}" defaultValue={saved?.accessKeyId || ''} />
            </label>
            <label className="field">
              <span className="field-label">Secret Access Key</span>
              <input name="secretAccessKey" type="password" required={!saved?.configured && !saved?.accessKeyId} maxLength={128} pattern="[a-zA-Z0-9]{16,128}" autoComplete="new-password" />
              {saved?.accessKeyId && <small className="muted">Để trống để giữ khóa bí mật đã lưu nếu endpoint và Access Key ID giữ nguyên.</small>}
            </label>
          </fieldset>
          {error && <InlineError className="error" role="alert">{error}</InlineError>}
          <div className="form-actions">
            <button type="button" className="ghost" disabled={busy} onClick={() => { setError(''); setEditing(false) }}>Hủy</button>
            <button type="submit" disabled={busy}>
              {busy ? 'Đang lưu…' : 'Lưu cấu hình'}
            </button>
          </div>
        </form>
        </R2ConfigDialog>
      )}
      {!editing && error && <InlineError className="error" role="alert">{error}</InlineError>}
      {message && <p className="success" role="status">{message}</p>}
    </section>
  )
}

function R2ConfigDialog({ children, onClose, busy }) {
  const open = (element) => {
    if (element && !element.open) element.showModal()
  }
  return (
    <dialog className="backup-r2-dialog" ref={open} aria-labelledby="r2-config-title" onCancel={(event) => {
      event.preventDefault()
      if (!busy) onClose()
    }}>
      {children}
      <ToastViewport inDialog />
    </dialog>
  )
}
