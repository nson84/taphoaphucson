import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { posWebPreview } from './vite.pos-preview.js'

export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === 'pos-preview' ? [posWebPreview()] : [])],
  server: mode === 'pos-preview' ? { host: '127.0.0.1', strictPort: true } : undefined,
}))
