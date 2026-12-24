import { createHash } from 'node:crypto'
import { noteService } from './application/notes.js'
import type { NoteRepository } from './domain/NoteRepository.js'
import { connect, mongoRepository } from './infrastructure/database.js'
import { makeApp, type HttpSettings } from './presentation/app.js'

const localOrigins = 'http://localhost:3000,http://127.0.0.1:3000'

export function settings(env: NodeJS.ProcessEnv): HttpSettings {
  const origins = (env.FRONTEND_ORIGINS ?? localOrigins).split(',').map(value => {
    const url = new URL(value.trim())
    if (!['https:', 'http:'].includes(url.protocol) || url.pathname !== '/' ||
        url.search || url.hash || url.username || url.password || url.hostname.includes('*')) {
      throw new Error('FRONTEND_ORIGINS must contain exact HTTP(S) origins')
    }
    return url.origin
  })
  const proxyHops = Number(env.TRUST_PROXY_HOPS || 0)
  if (!Number.isSafeInteger(proxyHops) || proxyHops < 0) throw new Error('Invalid TRUST_PROXY_HOPS')
  return { origins, proxyHops }
}

// The composition root is the only place where the database, hashing primitive,
// application use cases and HTTP adapter get wired together.
export function createApi(repo: NoteRepository, config: HttpSettings) {
  const sha256 = (value: string) => createHash('sha256').update(value).digest('hex')
  return makeApp(noteService(repo, sha256), config)
}

export async function openBackend() {
  const config = settings(process.env)
  const { db, client } = await connect()
  const app = createApi(mongoRepository(db), config)
  return { app, close: () => client.close() }
}
