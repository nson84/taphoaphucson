import { useEffect, useState } from 'react'
import { useToast } from './ToastContext'
import InlineError from './InlineError'

export default function ConfirmDialog({
  open,
  title,
  message,
  children,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Đóng',
  requirePin = false,
  hideConfirm = false,
  danger = false,
  busy = false,
  elevated = false,
  cardClassName = '',
  onConfirm,
  onClose,
}) {
  const toast = useToast()
  const [pin, setPin] = useState('')
  const [localError, setLocalError] = useState('')

  useEffect(() => {
    if (open) {
      setPin('')
      setLocalError('')
    }
  }, [open])

  if (!open) return null

  async function handleConfirm() {
    setLocalError('')
    if (requirePin && !pin.trim()) {
      setLocalError('Vui lòng nhập mã PIN')
      return
    }
    try {
      await onConfirm(requirePin ? pin.trim() : undefined)
    } catch (e) {
      const message = e.message || 'Thao tác thất bại'
      setLocalError(message)
      toast.error(message)
    }
  }

  return (
    <div
      className={`modal-backdrop${elevated ? ' modal-stack-top' : ''}`}
      role="presentation"
      onClick={onClose}
    >
      <div
        className={`modal-card${cardClassName ? ` ${cardClassName}` : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="confirm-title">{title}</h2>
        {children}
        {!children && message && <p className="muted">{message}</p>}
        {requirePin && !hideConfirm && (
          <label>
            Mã PIN
            <input
              name="confirmation-pin"
              type="password"
              autoComplete="new-password"
              inputMode="numeric"
              autoFocus
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
              placeholder="Nhập mã PIN"
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleConfirm()
              }}
            />
          </label>
        )}
        {localError && <InlineError clear={setLocalError} className="error">{localError}</InlineError>}
        <div className="actions">
          <button type="button" className="btn-cancel" onClick={onClose} disabled={busy}>
            {cancelLabel}
          </button>
          {!hideConfirm && (
            <button
              type="button"
              className={danger ? 'danger' : undefined}
              onClick={handleConfirm}
              disabled={busy}
            >
              {busy ? 'Đang xử lý...' : confirmLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
