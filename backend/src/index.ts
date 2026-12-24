import { config } from 'dotenv'
import { openBackend } from './bootstrap.js'

config({ quiet: true })

async function start() {
  const host = process.env.HOST || '127.0.0.1'
  const port = Number(process.env.PORT || 4000)
  const { app, close } = await openBackend()
  const server = app.listen(port, host, () => {
    console.log('NoteLock API listening on http://' + host + ':' + port)
  })
  const shutdown = () => server.close(() => { void close() })
  process.once('SIGTERM', shutdown)
  process.once('SIGINT', shutdown)
}

start().catch(error => {
  console.error('Could not start NoteLock API. Check backend environment and MongoDB access.', error.name, error.code || '')
  process.exit(1)
})
