import { useToast } from '../../shared/ToastContext'
import { useEffect, useRef, useState } from 'react'
import { api, appInvoke, webPreview } from '../../shared/api'
import R2BackupSettings from './R2BackupSettings'
import InlineError from '../../shared/InlineError'

const r2StatusLabels = {
  verified: 'Đã xác minh trên R2',
  pending: 'Chờ gửi lên R2',
  unconfigured: 'Chưa cấu hình R2',
  unavailable: 'Chưa đọc được trạng thái R2',
}

export default function BackupPage() {
  const toast = useToast()
  const canBackUp = Boolean(appInvoke())
  const [backupDownloading, setBackupDownloading] = useState(false)
  const [backupError, setBackupError] = useState('')
  const [backupSuccess, setBackupSuccess] = useState('')
  const [backupFolder, setBackupFolder] = useState('')
  const [backupFiles, setBackupFiles] = useState([])
  const [selectedBackup, setSelectedBackup] = useState('')
  const [restoreFromR2, setRestoreFromR2] = useState(false)
  const [r2ArchiveName, setR2ArchiveName] = useState('')
  const restoreCodeInput = useRef(null)
  const [recoveryCode, setRecoveryCode] = useState('')

  useEffect(() => {
    if (!recoveryCode) return
    const hide = setTimeout(() => setRecoveryCode(''), 60_000)
    return () => clearTimeout(hide)
  }, [recoveryCode])

  useEffect(() => {
    if (canBackUp) {
      api('/api/settings/backup/folder').then(setBackupFolder).catch((err) => setBackupError(err.message))
      api('/api/settings/backup/files').then(setBackupFiles).catch((err) => setBackupError(err.message))
    }
  }, [canBackUp])

  async function onStageRestore() {
    const code = restoreCodeInput.current?.value.trim()
    if (restoreCodeInput.current) restoreCodeInput.current.value = ''
    setBackupError('')
    setBackupSuccess('')
    setBackupDownloading(true)
    try {
      const profile = await api('/api/settings/backup/stage', {
        method: 'POST',
        body: JSON.stringify({
          filename: restoreFromR2 ? r2ArchiveName.trim() : selectedBackup,
          recoveryCode: code || undefined,
          fromR2: restoreFromR2,
        }),
      })
      setBackupSuccess(`Đã xác minh và giải nén vào hồ sơ riêng: ${profile}`)
      toast.success('Đã xác minh và giải nén bản sao lưu')
    } catch (err) {
      setBackupError(err.message)
      toast.error(err.message)
    } finally {
      setBackupDownloading(false)
    }
  }

  async function onRevealRecoveryCode(event) {
    event.preventDefault()
    const form = event.currentTarget
    const pin = form.elements.recoveryPin.value
    form.reset()
    setRecoveryCode('')
    setBackupError('')
    setBackupDownloading(true)
    try {
      const code = await api('/api/settings/backup/recovery-code', {
        method: 'POST',
        body: JSON.stringify({ pin }),
      })
      setRecoveryCode(code)
      toast.success('Đã hiện mã khôi phục')
    } catch (err) {
      setBackupError(err.message)
      toast.error(err.message)
    } finally {
      setBackupDownloading(false)
    }
  }

  return (
    <section className="backup-page" aria-label="Sao lưu và phục hồi dữ liệu">
      <div className="form-card">
        <div className="form-section">
          <h2 className="form-section-title">Sao lưu tự động</h2>
          <ul className="backup-schedule">
            <li><strong>Sau 30 giây</strong><span>Kể từ khi mở ứng dụng</span></li>
            <li><strong>Mỗi 4 giờ</strong><span>Trong khi ứng dụng đang chạy</span></li>
            <li><strong>Khi thoát</strong><span>{webPreview ? 'Khi tiến trình dữ liệu web dừng bình thường' : 'Khi đóng ứng dụng hoặc Windows kết thúc phiên'}</span></li>
          </ul>
        </div>
      </div>
      <div className="form-card">
        <R2BackupSettings />
      </div>
      {canBackUp && (
        <div className="form-card">
          <div className="form-section">
            <h2 className="form-section-title">Bản sao lưu trên máy</h2>
            <label className="field full">
              <span className="field-label">Thư mục sao lưu</span>
              <input
                readOnly
                value={backupFolder || 'Chưa chọn'}
                placeholder="Chưa chọn thư mục"
              />
            </label>
            <div className="form-actions">
              {canBackUp && (
                <button
                  type="button"
                  disabled={backupDownloading}
                  onClick={() => api('/api/settings/backup/files').then(setBackupFiles).catch((err) => setBackupError(err.message))}
                >
                  Cập nhật trạng thái R2
                </button>
              )}
            </div>
            {canBackUp && (
              <details>
                <summary>Lịch sử sao lưu ({backupFiles.length})</summary>
                {backupFiles.length === 0 ? <p className="muted">Chưa có bản sao lưu.</p> : (
                  <ul className="backup-history">
                    {backupFiles.map(({ filename, r2Status }) => (
                      <li key={filename}><strong>{filename}</strong><span>{r2StatusLabels[r2Status]}</span></li>
                    ))}
                  </ul>
                )}
              </details>
            )}
          </div>
        </div>
      )}
      {canBackUp && (
        <div className="form-card">
          <div className="form-section">
            <h2 className="form-section-title">Phục hồi dữ liệu</h2>
            <div className="form-grid">
              <label className="field">
                <span className="field-label">Nguồn bản sao</span>
                <select value={restoreFromR2 ? 'r2' : 'local'} onChange={(event) => setRestoreFromR2(event.target.value === 'r2')}>
                  <option value="local">Trên máy</option>
                  <option value="r2">Cloudflare R2</option>
                </select>
              </label>
              <label className="field">
                <span className="field-label">{restoreFromR2 ? 'Tên file .psbak trên R2' : 'Bản sao để kiểm tra'}</span>
                {restoreFromR2 ? (
                  <input value={r2ArchiveName} onChange={(event) => setR2ArchiveName(event.target.value)} maxLength={96} />
                ) : (
                  <select value={selectedBackup} onChange={(event) => setSelectedBackup(event.target.value)}>
                    <option value="">Chọn bản sao lưu</option>
                    {backupFiles.map(({ filename, r2Status }) => (
                      <option key={filename} value={filename}>{filename} · {r2StatusLabels[r2Status]}</option>
                    ))}
                  </select>
                )}
              </label>
              <label className="field">
                <span className="field-label">Mã khôi phục nếu dùng bản sao từ máy khác</span>
                <input ref={restoreCodeInput} type="password" maxLength={115} autoComplete="off" />
              </label>
              <button type="button" className="btn-lg" disabled={backupDownloading || !(restoreFromR2 ? r2ArchiveName.trim() : selectedBackup)} onClick={onStageRestore}>
                Kiểm tra và giải nén ra hồ sơ riêng
              </button>
            </div>
          </div>
        </div>
      )}
      {backupError && <InlineError className="error" role="alert">{backupError}</InlineError>}
      {backupSuccess && <p className="success" role="status">{backupSuccess}</p>}
      {canBackUp && backupFiles.length > 0 && (
        <form className="form-card" onSubmit={onRevealRecoveryCode}>
          <div className="form-section">
            <h2 className="form-section-title">Mã khôi phục</h2>
            <p className="muted">Cất mã ở nơi riêng, tách khỏi bản sao lưu. Ai có mã và bản sao đều có thể đọc dữ liệu.</p>
            <label className="field">
              <span className="field-label">PIN để hiện mã</span>
              <input type="password" name="recoveryPin" inputMode="numeric" autoComplete="off" required />
            </label>
            <div className="form-actions">
              <button type="submit" disabled={backupDownloading}>Hiện mã trong 60 giây</button>
              {recoveryCode && <button type="button" onClick={() => setRecoveryCode('')}>Ẩn mã</button>}
            </div>
            {recoveryCode && <textarea readOnly aria-label="Mã khôi phục" value={recoveryCode} />}
          </div>
        </form>
      )}
    </section>
  )
}
