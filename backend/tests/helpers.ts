import { once } from 'node:events'
import { strict as assert } from 'node:assert'
import { createHash, randomBytes } from 'node:crypto'
import type { NoteRepository } from '../src/domain/NoteRepository.js'
import { createApi, settings } from '../src/bootstrap.js'
import { isEnvelope, type Write } from '../src/domain/note.js'

export async function serve(repo: NoteRepository, origin = 'http://localhost:3000') {
  const server = createApi(repo, settings({ FRONTEND_ORIGINS: origin })).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const addr = server.address()
  if (!addr || typeof addr === 'string') throw Error()
  const base = 'http://127.0.0.1:' + addr.port
  return { base, close: () => server.close() }
}

const hex = (size: number) => randomBytes(size).toString('hex')

// The API handles opaque ciphertext. Its tests need no browser implementation.
function fixture() {
  const token = hex(32)
  const revision = hex(16)
  const body: Write = {
    version: 1, revision, iv: hex(12), salt: hex(16),
    ciphertext: randomBytes(160).toString('base64'),
    editHash: createHash('sha256').update(token).digest('hex'),
  }
  return { body, access: { token, revision } }
}

export async function lifecycle(repo: NoteRepository, name: string) {
  const { base, close } = await serve(repo)
  const url = base + '/api/notes/' + name
  function mutate(method: string, note?: Write, access?: { token: string, revision: string }) {
    const headers = new Headers({ 'Content-Type': 'application/json' })
    if (access) {
      headers.set('Authorization', 'Bearer ' + access.token)
      headers.set('X-Note-Revision', access.revision)
    }
    return fetch(url, { method, headers, body: JSON.stringify(note) }).then(r => r.status)
  }
  try {
    const { body, access } = fixture()
    assert.equal((await fetch(url)).status, 404)
    const createResults = await Promise.all([mutate('POST', body), mutate('POST', body)])
    assert.deepEqual(createResults.sort(), [204, 409])
    const returned = await (await fetch(url)).json()
    assert.ok(isEnvelope(returned))
    assert.deepEqual(Object.keys(returned).sort(), ['ciphertext', 'iv', 'revision', 'salt', 'version'])
    assert.equal(returned.ciphertext, body.ciphertext)
    const fake = { ...access, token: hex(32) }
    const changed = fixture()
    assert.equal(await mutate('PUT', changed.body, fake), 409)
    assert.equal(await mutate('DELETE', undefined, fake), 409)
    assert.equal(await mutate('DELETE'), 400)
    const invalid = { ...changed.body, password: 'dummy' }
    assert.equal(await mutate('PUT', invalid, access), 400)
    const races = await Promise.all([mutate('PUT', changed.body, access), mutate('PUT', changed.body, access)])
    assert.deepEqual(races.sort(), [204, 409])
    assert.equal(await mutate('DELETE', undefined, access), 409)
    const latest = await (await fetch(url)).json()
    assert.ok(isEnvelope(latest))
    assert.equal(latest.ciphertext, changed.body.ciphertext)
    assert.equal(await mutate('DELETE', undefined, changed.access), 204)
    assert.equal((await fetch(url)).status, 404)
  } finally { close() }
}
