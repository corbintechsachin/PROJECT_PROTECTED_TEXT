import express from 'express'
import type { ErrorRequestHandler, Request, Response } from 'express'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import cors from 'cors'
import { InvalidRequest, type Notes } from '../application/notes.js'

function limiter(limit: number) {
  return rateLimit({
    windowMs: 60_000, limit, standardHeaders: 'draft-7', legacyHeaders: false,
    message: { error: 'Too many requests. Wait a minute and try again.' },
  })
}

function applied(res: Response, ok: boolean) {
  if (ok) res.status(204).end()
  else res.status(409).json({ error: 'This version can no longer be edited.' })
}

const proof = (req: Request) => req.get('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1]

export interface HttpSettings {
  origins: readonly string[]
  proxyHops: number
}

export function makeApp(service: Notes, settings: HttpSettings) {
  const app = express()
  app.disable('x-powered-by')
  app.disable('etag')
  app.set('trust proxy', settings.proxyHops)
  app.use(helmet({
    referrerPolicy: { policy: 'no-referrer' },
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'none'"], scriptSrc: ["'self'"], styleSrc: ["'self'"],
        imgSrc: ["'self'", 'data:'], fontSrc: ["'self'"], connectSrc: ["'self'"],
        baseUri: ["'none'"], formAction: ["'none'"], frameAncestors: ["'none'"],
      },
    },
  }))
  app.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store')
    res.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
    next()
  })
  const allowed = new Set(settings.origins)
  app.use((req, res, next) => {
    res.vary('Origin')
    const origin = req.get('Origin')
    if (origin ? !allowed.has(origin) : req.get('Sec-Fetch-Site') === 'cross-site') {
      res.status(403).json({ error: 'Origin is not allowed.' })
      return
    }
    next()
  })
  app.use(cors({
    origin: Array.from(allowed),
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Note-Revision'],
    maxAge: 600,
  }))
  app.get(['/health', '/api/_health'], limiter(120), async (_req, res) => {
    await service.health()
    res.json({ status: 'ok' })
  })
  const api = express.Router()
  app.use('/api', api)
  api.use(limiter(120))
  const writes = limiter(40)
  const creates = limiter(12)
  api.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return writes(req, res, next)
    } else next()
  })
  const json = express.json({ limit: '1400kb', inflate: false })
  api.get('/notes/:name', async (req, res) => {
    const note = await service.read(req.params.name)
    if (note) res.json(note)
    else res.status(404).json({ error: 'Available' })
  })
  api.post('/notes/:name', creates, json, async (req, res) => {
    applied(res, await service.create(String(req.params.name), req.body))
  })
  api.put('/notes/:name', json, async (req, res) => {
    applied(res, await service.replace(req.params.name, req.body, req.get('X-Note-Revision'), proof(req)))
  })
  api.delete('/notes/:name', async (req, res) => {
    applied(res, await service.remove(req.params.name, req.get('X-Note-Revision'), proof(req)))
  })
  api.use((_req, res) => res.status(404).json({ error: 'Unknown endpoint.' }))
  app.use((_req, res) => res.status(404).json({ error: 'Unknown endpoint.' }))
  app.use(errors)
  return app
}

// Never echo request bodies, credentials, MongoDB error messages or stack traces.
const errors: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof InvalidRequest || error instanceof URIError || error?.status === 400) {
    res.status(400).json({ error: 'Invalid request.' })
  } else if (error?.status === 413 || error?.status === 415) {
    res.status(error.status).json({ error: 'Unsupported request size or format.' })
  } else {
    console.error('Storage or server error:', error?.name || 'unknown')
    res.status(503).json({ error: 'Service temporarily unavailable.' })
  }
}
