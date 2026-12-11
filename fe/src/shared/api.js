import { tauriApi, tauriInvoke } from './tauriApi'

const TOKEN_KEY = 'taphoa_token'

export function getToken() {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token)
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY)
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
    if (window.location.pathname !== '/login') window.location.replace('/login')
  }
  const invoke = tauriInvoke()
  if (!invoke) throw new Error('Mở ứng dụng Phúc Sơn trên Windows để truy cập dữ liệu')
  try {
    return await tauriApi(invoke, path, options, token)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (message === 'Chưa đăng nhập') handleUnauthorized()
    throw new Error(message)
  }
}
