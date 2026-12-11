import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { CircleAlert, CircleCheck, Info } from 'lucide-react'

const ToastContext = createContext(null)
const ToastItemsContext = createContext([])

let toastId = 0

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const notify = useCallback(
    (message, type = 'info', durationMs = 3500) => {
      const id = ++toastId
      const ms = type === 'success' || type === 'error' ? Math.max(durationMs, 4200) : durationMs
      setToasts((prev) => [...prev, { id, message, type }])
      if (ms > 0) {
        window.setTimeout(() => dismiss(id), ms)
      }
      return id
    },
    [dismiss],
  )

  const value = useMemo(
    () => ({
      notify,
      success: (message) => notify(message, 'success'),
      error: (message) => notify(message, 'error'),
      dismiss,
    }),
    [notify, dismiss],
  )

  useEffect(() => {
    let pendingField = null
    function onInvalid(event) {
      const field = event.target
      if (!field.form) return
      event.preventDefault()
      if (pendingField) return
      pendingField = field
      queueMicrotask(() => {
        const invalid = pendingField
        pendingField = null
        if (!invalid.isConnected) return
        invalid.focus()
        invalid.scrollIntoView({ block: 'nearest' })
        const fieldLabel = invalid.labels?.[0]
        const label = invalid.getAttribute('aria-label') || fieldLabel?.querySelector('.field-label')?.textContent.trim()
          || fieldLabel?.textContent.trim() || invalid.placeholder || 'Trường nhập'
        const detail = invalid.validity.valueMissing ? 'Vui lòng điền hoặc chọn giá trị.' : 'Giá trị chưa đúng yêu cầu.'
        value.error(`${label}: ${detail}`)
      })
    }
    document.addEventListener('invalid', onInvalid, true)
    return () => document.removeEventListener('invalid', onInvalid, true)
  }, [value])

  return (
    <ToastContext.Provider value={value}>
      <ToastItemsContext.Provider value={toasts}>
        {children}
        <ToastViewport />
      </ToastItemsContext.Provider>
    </ToastContext.Provider>
  )
}

export function ToastViewport({ inDialog = false }) {
  const toasts = useContext(ToastItemsContext)
  const { dismiss } = useToast()
  return (
      <div className={`toast-viewport${inDialog ? ' toast-viewport-in-dialog' : ''}`} aria-live="polite" aria-relevant="additions">
        {toasts.map((t) => {
          const ToastIcon = t.type === 'success' ? CircleCheck : t.type === 'error' ? CircleAlert : Info
          return (
          <div key={t.id} className={`toast toast-${t.type}`} role="status">
            <ToastIcon className="toast-icon" size={18} aria-hidden />
            <span className="toast-message">{t.message}</span>
            <button
              type="button"
              className="toast-close"
              aria-label="Đóng"
              onClick={() => dismiss(t.id)}
            >
              ×
            </button>
          </div>
          )
        })}
      </div>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) {
    throw new Error('useToast phải dùng trong ToastProvider')
  }
  return ctx
}
