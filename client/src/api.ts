import { isEnvelope } from '../../shared/note'
import type { Write, Envelope } from '../../shared/note'
import type { Access } from './crypto'

export class Conflict extends Error {}
export class RateLimit extends Error {}

async function request(name: string, method: string, previous?: Access, note?: Write) {
  const headers = new Headers()
  if (note) headers.set('Content-Type', 'application/json')
  if (previous) {
    headers.set('Authorization', 'Bearer ' + previous.token)
    headers.set('X-Note-Revision', previous.revision)
  }
  const response = await fetch('/api/notes/' + encodeURIComponent(name), {
    method, headers, body: note ? JSON.stringify(note) : undefined,
    cache: 'no-store', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(25_000),
  })
  if (response.status === 409) throw new Conflict()
  if (response.status === 429) throw new RateLimit()
  return response
}

export async function loadNote(name: string): Promise<Envelope | null> {
  const response = await request(name, 'GET')
  const body = await response.json()
  if (response.status === 404 && body?.error === 'Available') return null
  if (!response.ok || !isEnvelope(body)) throw new Error('Could not open the note.')
  return body
}

export async function writeNote(name: string, note: Write, previous?: Access) {
  const response = await request(name, previous ? 'PUT' : 'POST', previous, note)
  if (response.status !== 204) throw new Error('Could not save.')
}

export async function removeNote(name: string, access: Access) {
  const response = await request(name, 'DELETE', access)
  if (response.status !== 204) throw new Error('Could not delete.')
}
