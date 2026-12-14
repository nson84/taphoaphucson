import { tauriApi, tauriInvoke } from './tauriApi'

const TOKEN_KEY = 'taphoa_token'
export const webPreview = import.meta.env.DEV && import.meta.env.MODE === 'pos-preview'

async function invokeWebPreview(command, args = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (command === 'preview_import_products' || command === 'preview_save_product_image' ||
    (command === 'preview_bank_qr_update' && args.input?.imageContent)) {
    headers['X-POS-Upload'] = '1'
  }
  const response = await fetch('/__pos_preview/invoke', {
    method: 'POST',
    headers,
    body: JSON.stringify({ command, args }),
  })
  const reply = await response.json()
  if (!response.ok || reply.error) throw new Error(reply.error || 'Bản web thử không phản hồi')
  return reply.data
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token)
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY)
}

export function appInvoke() {
  return tauriInvoke() || (webPreview ? invokeWebPreview : null)
}

export async function apiUpload(path, formData) {
  return api(path, { method: 'POST', body: formData, headers: {} })
}

export async function api(path, options = {}) {
  const token = getToken()
  const isLogin = path.split('?')[0] === '/api/auth/login'
  function handleUnauthorized() {
    if (isLogin || getToken() !== token) return
    clearToken()
    const { pathname, search, hash } = window.location
    if (pathname !== '/login') {
      const query = new URLSearchParams({ returnTo: pathname + search + hash })
      window.location.replace(`/login?${query}`)
    }
  }
  const invoke = appInvoke()
  if (!invoke) throw new Error('Mở ứng dụng Phúc Sơn trên Windows để truy cập dữ liệu')
  try {
    return await tauriApi(invoke, path, options, token)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (message === 'Chưa đăng nhập') handleUnauthorized()
    throw new Error(message)
  }
}
