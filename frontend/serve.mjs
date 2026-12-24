import { createServer } from 'node:http'
import { access } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import sirv from 'sirv'

const root = fileURLToPath(new URL('./dist/', import.meta.url))
await access(root + 'index.html').catch(() => { throw new Error('Build the frontend with npm run build first.') })
const serve = sirv(root, {
  single: true,
  setHeaders(response, pathname) {
    response.setHeader('Cache-Control', pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-store')
  },
})
const host = process.env.HOST || '127.0.0.1'
const port = Number(process.env.PORT || 3000)
createServer((request, response) => {
  response.setHeader('X-Frame-Options', 'DENY')
  response.setHeader('X-Content-Type-Options', 'nosniff')
  response.setHeader('Referrer-Policy', 'no-referrer')
  response.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end()
    return
  }
  serve(request, response)
}).listen(port, host, () => console.log('NoteLock frontend listening on http://' + host + ':' + port))
