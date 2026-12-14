import { Children, isValidElement, useEffect, useState } from 'react'
import { ERROR_DURATION_MS, useToast } from './ToastContext'

function errorText(children) {
  return Children.toArray(children).map((child) =>
    isValidElement(child) ? errorText(child.props.children) : String(child),
  ).join('')
}

export default function InlineError({ as: Element = 'p', children, clear, ...props }) {
  const { error: notifyError } = useToast()
  const message = errorText(children).trim()
  const [expired, setExpired] = useState(null)

  useEffect(() => {
    setExpired(null)
    if (!message) return undefined
    notifyError(message)
    const timeout = window.setTimeout(() => {
      setExpired(message)
      clear?.('')
    }, ERROR_DURATION_MS)
    return () => window.clearTimeout(timeout)
  }, [message, clear, notifyError])

  if (!message || expired === message) return null
  return <Element {...props}>{children}</Element>
}
