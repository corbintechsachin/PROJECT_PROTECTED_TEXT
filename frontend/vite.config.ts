import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const origin = new URL(env.VITE_API_URL || 'http://localhost:4000')
  if (!['http:', 'https:'].includes(origin.protocol) || origin.username || origin.password ||
      origin.search || origin.hash || origin.pathname !== '/' || origin.hostname.includes('*')) {
    throw new Error('VITE_API_URL must be the public HTTP(S) backend origin, without a path or credentials.')
  }
  if (origin.protocol === 'http:' && !['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname)) {
    throw new Error('Use HTTPS for remote API connections.')
  }
  const policy = [
    "default-src 'none'", "script-src 'self'", "style-src 'self'", "font-src 'self'",
    "img-src 'self' data:", "connect-src 'self' " + origin.origin, "base-uri 'none'", "form-action 'none'",
  ].join('; ')
  return {
    define: { 'import.meta.env.VITE_API_URL': JSON.stringify(origin.origin) },
    server: {
      host: process.env.HOST || '127.0.0.1',
      port: Number(process.env.PORT || 3000),
      strictPort: true,
      fs: { allow: [process.cwd()] },
      headers: { 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY' },
    },
    plugins: [react(), {
      name: 'notelock-html-policy',
      apply: 'build' as const,
      transformIndexHtml() {
        return [{
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: policy },
          injectTo: 'head-prepend' as const,
        }]
      },
    }],
  }
})
