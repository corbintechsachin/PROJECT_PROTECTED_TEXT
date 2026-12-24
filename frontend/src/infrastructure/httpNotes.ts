import { isEnvelope } from '../domain/note'
import type { Write, Envelope } from '../domain/note'
import { Conflict, RateLimit, type NoteRepository, type Proof } from '../application/ports'

export function httpNotes(origin: string, send: typeof fetch = fetch): NoteRepository {
  async function request(name: string, method: string, previous?: Proof, note?: Write) {
    const headers = new Headers()
    if (note) headers.set('Content-Type', 'application/json')
    if (previous) {
      headers.set('Authorization', 'Bearer ' + previous.token)
      headers.set('X-Note-Revision', previous.revision)
    }
    const response = await send(origin + '/api/notes/' + encodeURIComponent(name), {
      method, headers, body: note ? JSON.stringify(note) : undefined,
      cache: 'no-store', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(25_000),
    })
    if (response.status === 409) throw new Conflict()
    if (response.status === 429) throw new RateLimit()
    return response
  }

  async function loadNote(name: string): Promise<Envelope | null> {
    const response = await request(name, 'GET')
    const body = await response.json()
    if (response.status === 404 && body?.error === 'Available') return null
    if (!response.ok || !isEnvelope(body)) throw new Error('Could not open the note.')
    return body
  }

  async function writeNote(name: string, note: Write, previous?: Proof) {
    const response = await request(name, previous ? 'PUT' : 'POST', previous, note)
    if (response.status !== 204) throw new Error('Could not save.')
  }

  async function removeNote(name: string, access: Proof) {
    const response = await request(name, 'DELETE', access)
    if (response.status !== 204) throw new Error('Could not delete.')
  }

  return { read: loadNote, write: writeNote, remove: removeNote }
}
