// From Uiverse.io by kennyotsu - https://uiverse.io/kennyotsu/giant-sloth-18
// MIT License, Copyright (c) kennyotsu (kotsu), kennyotsu (kotsu)
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { CircleAlert, Info, X } from 'lucide-react'
import './Toast.css'

const ToastContext = createContext(null)
const ToastItemsContext = createContext([])
export const ERROR_DURATION_MS = 3000
const toastTitles = {
  success: 'Thành công',
  error: 'Đã xảy ra lỗi',
  info: 'Thông báo',
}

let toastId = 0

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const activeErrors = useRef(new Map())
  const timeouts = useRef(new Map())

  const dismiss = useCallback((id) => {
    window.clearTimeout(timeouts.current.get(id))
    timeouts.current.delete(id)
    for (const [message, errorId] of activeErrors.current) {
      if (errorId === id) activeErrors.current.delete(message)
    }
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const notify = useCallback(
    (message, type = 'info', durationMs = 3500) => {
      const errorKey = type === 'error' ? String(message).trim().replace(/\s+/g, ' ') : null
      if (errorKey && activeErrors.current.has(errorKey)) return activeErrors.current.get(errorKey)
      const id = ++toastId
      const ms = type === 'error' ? ERROR_DURATION_MS : type === 'success' ? Math.max(durationMs, 4200) : durationMs
      if (errorKey) activeErrors.current.set(errorKey, id)
      setToasts((prev) => [...prev, { id, message, type, duration: ms }])
      if (ms > 0) {
        timeouts.current.set(id, window.setTimeout(() => dismiss(id), ms))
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
      {toasts.map(({ id, message, type, duration }) => (
        <div
          key={id}
          className={`toast-card toast-card--${type}${duration > 0 ? ' toast-card--timed' : ''}`}
          style={duration > 0 ? { '--toast-duration': `${duration}ms` } : undefined}
        >
          {type === 'success' ? (
            <svg className="toast-card-icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
              <path fillRule="evenodd" clipRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" />
            </svg>
          ) : type === 'error' ? (
            <CircleAlert className="toast-card-icon" aria-hidden />
          ) : (
            <Info className="toast-card-icon" aria-hidden />
          )}
          <div className="toast-card-content">
            <p className="toast-card-title">{toastTitles[type] || toastTitles.info}</p>
            <p className="toast-card-message">{message}</p>
          </div>
          <button type="button" className="toast-close" aria-label="Đóng thông báo" onClick={() => dismiss(id)}>
            <X size={16} aria-hidden="true" />
          </button>
          {duration > 0 && <span className="toast-progress" aria-hidden="true" />}
        </div>
      ))}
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
