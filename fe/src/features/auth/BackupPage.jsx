import { useEffect, useState } from 'react'
import { api, appInvoke } from '../../shared/api'
import { useToast } from '../../shared/ToastContext'
import R2BackupSettings from './R2BackupSettings'
import InlineError from '../../shared/InlineError'

const labels = {
  verified: 'Đã xác minh trên R2',
  pending: 'Chờ đồng bộ R2',
  expired: 'Đã hết hạn trên R2 · còn bản trên máy',
  unconfigured: 'Chưa cấu hình R2',
  unavailable: 'Chưa đọc được trạng thái R2',
  remote: 'Có trên R2',
}

function backupTime(filename) {
  const parts = /^phuc-son-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})-/.exec(filename)
  if (!parts) return filename
  const [, year, month, day, hour, minute, second] = parts
  return `${day}/${month}/${year} · ${hour}:${minute}:${second}`
}

export default function BackupPage() {
  const toast = useToast()
  const available = Boolean(appInvoke())
  const [files, setFiles] = useState([])
  const [r2Files, setR2Files] = useState([])
  const [r2Error, setR2Error] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [restoredProfile, setRestoredProfile] = useState('')
  const [target, setTarget] = useState(null)
  const [showCode, setShowCode] = useState(false)
  const [code, setCode] = useState('')

  useEffect(() => {
    if (available) refresh().catch((err) => setError(err.message))
  }, [available])

  useEffect(() => {
    if (!code) return
    const timer = setTimeout(() => setCode(''), 60_000)
    return () => clearTimeout(timer)
  }, [code])

  async function run(action) {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function backup() {
    await run(async () => {
      const result = await api('/api/settings/backup/download', { method: 'POST' })
      await refresh()
      if (result.cloudError) setError(result.cloudError)
      toast.success('Đã tạo bản sao lưu trên máy')
    })
  }

  async function refresh() {
    setFiles(await api('/api/settings/backup/files'))
    setR2Error('')
    try {
      setR2Files(await api('/api/settings/backup/r2/files'))
    } catch (err) {
      setR2Error(err.message)
    }
  }

  async function sync() {
    await run(async () => {
      await api('/api/settings/backup/r2/sync', { method: 'POST' })
      await refresh()
      toast.success('Đã kiểm tra và đồng bộ R2')
    })
  }

  async function restore(event) {
    event.preventDefault()
    const form = event.currentTarget
    const recoveryCode = form.elements.recoveryCode.value.trim()
    const filename = (target.filename || form.elements.filename.value).trim()
    if (!recoveryCode || !filename) return
    form.elements.recoveryCode.value = ''
    await run(async () => {
      const profile = await api('/api/settings/backup/stage', {
        method: 'POST',
        body: JSON.stringify({ filename, recoveryCode, fromR2: target.fromR2 }),
      })
      setTarget(null)
      setRestoredProfile(profile)
      toast.success('Đã xác minh và dựng bản sao trong hồ sơ riêng')
    })
  }

  async function revealCode(event) {
    event.preventDefault()
    const form = event.currentTarget
    const pin = form.elements.recoveryPin.value
    form.reset()
    setCode('')
    await run(async () => {
      setCode(await api('/api/settings/backup/recovery-code', {
        method: 'POST',
        body: JSON.stringify({ pin }),
      }))
    })
  }

  const history = new Map(files.map((item) => [item.filename, item.r2Status]))
  for (const filename of r2Files) history.set(filename, 'remote')
  const historyRows = [...history].sort(([a], [b]) => b.localeCompare(a))

  return (
    <section className="backup-page form-card" aria-label="Sao lưu và phục hồi dữ liệu">
      <R2BackupSettings onSaved={available ? refresh : undefined} >
        {available && <>
          <button type="button" disabled={busy} onClick={backup}>Sao lưu</button>
          <button type="button" disabled={busy} onClick={sync}>Đồng bộ R2</button>
          <button type="button" disabled={busy} onClick={() => {
            setShowCode(!showCode)
            setCode('')
          }}>Mã khôi phục</button>
        </>}
      </R2BackupSettings>
      {available && <div className="form-section">
        {showCode && <form onSubmit={revealCode}>
          <label className="field">
            <span className="field-label">PIN để hiện mã khôi phục</span>
            <input type="password" name="recoveryPin" inputMode="numeric" autoComplete="off" required />
          </label>
          <div className="form-actions">
            <button type="submit" disabled={busy}>Hiện mã trong 60 giây</button>
            {code && <button type="button" onClick={() => setCode('')}>Ẩn mã</button>}
          </div>
          {code && <textarea readOnly aria-label="Mã khôi phục" value={code} />}
        </form>}
        <h2 className="form-section-title">Lịch sử sao lưu</h2>
        <p className="muted">R2 giữ tối đa 50 bản sao lưu mới nhất của cửa hàng.</p>
        {r2Error && <p className="muted" role="status">Chưa tải được danh sách R2. {r2Error}</p>}
        {historyRows.length ? <ul className="backup-history">
          {historyRows.map(([filename, r2Status]) => <li key={filename}>
            <strong title={filename}>{backupTime(filename)}</strong>
            <span>{labels[r2Status]}</span>
            <button type="button" disabled={busy} onClick={() => {
              setError('')
              setTarget({ filename, fromR2: ['remote', 'verified'].includes(r2Status) })
            }}>{['remote', 'verified'].includes(r2Status) ? 'Khôi phục từ R2' : 'Khôi phục từ máy'}</button>
          </li>)}
        </ul> : <p className="muted">Chưa có bản sao lưu.</p>}
        <div className="form-actions">
          <button type="button" className="ghost" disabled={busy} onClick={() => run(refresh)}>Cập nhật danh sách</button>
          <button type="button" className="ghost" disabled={busy} onClick={() => {
            setError('')
            setTarget({ filename: '', fromR2: true })
          }}>Khôi phục bản khác từ R2</button>
        </div>
        {target && <form key={target.filename} onSubmit={restore}>
          <h3>Khôi phục {target.filename ? backupTime(target.filename) : 'từ R2'}</h3>
          <p>Bản sao được xác minh và dựng trong một hồ sơ riêng.</p>
          {!target.filename && <label className="field">
            <span className="field-label">Tên file .psbak trên R2</span>
            <input name="filename" maxLength={96} required />
          </label>}
          <label className="field">
            <span className="field-label">Mã khôi phục</span>
            <input name="recoveryCode" type="password" maxLength={115} autoComplete="off" required />
          </label>
          <div className="form-actions">
            <button type="button" className="ghost" disabled={busy} onClick={() => setTarget(null)}>Hủy</button>
            <button type="submit" disabled={busy}>Khôi phục</button>
          </div>
        </form>}
        {restoredProfile && <p className="success" role="status">Hồ sơ đã phục hồi: {restoredProfile}</p>}
        {error && <InlineError className="error" role="alert">{error}</InlineError>}
      </div>}
    </section>
  )
}
