import { config } from 'dotenv'
import express from 'express'
import { createServer } from 'node:http'
import { resolve } from 'node:path'
import { connect, mongoRepository } from './infrastructure/database.js'
import { makeApp, errors } from './presentation/app.js'

config({ quiet: true })

async function start() {
  const dev = process.argv.includes('--dev')
  const host = process.env.HOST || '127.0.0.1'
  const port = Number(process.env.PORT || 3000)
  const { client, db } = await connect()
  const app = makeApp(mongoRepository(db), dev)
  const server = createServer(app)
  let closeVite: (() => Promise<void>) | undefined
  if (dev) {
    const { createServer: createVite } = await import('vite')
    const vite = await createVite({
      server: { middlewareMode: true, ws: { server } },
    })
    app.use(vite.middlewares)
    closeVite = () => vite.close()
  } else {
    const root = resolve('dist/public')
    app.use('/assets', express.static(resolve(root, 'assets'), { maxAge: '1y', immutable: true, index: false }))
    app.use(express.static(root, { index: false, cacheControl: false, redirect: false }))
    app.get(['/', '/:name'], (_req, res) => res.sendFile(resolve(root, 'index.html'), { cacheControl: false }))
    app.use((_req, res) => res.status(404).send('Page not found'))
  }
  app.use(errors)
  server.listen(port, host, () => {
    console.log('NoteLock connected to MongoDB and listening on http://' + host + ':' + port)
  })
  const shutdown = () => {
    void closeVite?.()
    server.close(() => { void client.close() })
  }
  process.once('SIGTERM', shutdown)
  process.once('SIGINT', shutdown)
}

start().catch(error => {
  console.error('Could not start NoteLock. Check .env, MongoDB access and the build.', error.name, error.code || '')
  process.exit(1)
})
