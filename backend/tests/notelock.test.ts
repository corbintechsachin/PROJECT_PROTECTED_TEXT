import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import type { Condition, NoteRepository } from '../src/domain/NoteRepository.js'
import { normalizeName, validName, type Write } from '../src/domain/note.js'
import { settings } from '../src/bootstrap.js'
import { lifecycle, serve } from './helpers.js'

function memory(): NoteRepository {
  const map = new Map<string, Write>()
  function matches(id: string, prev: Condition) {
    const note = map.get(id)
    return note?.revision === prev.revision && note.editHash === prev.editHash
  }
  return {
    async ping() {},
    async read(id) {
      const note = map.get(id)
      if (!note) return null
      const { editHash, ...publicFields } = note
      return publicFields
    },
    async create(id, note) {
      if (map.has(id)) return false
      map.set(id, note)
      return true
    },
    async replace(id, prev, note) {
      if (!matches(id, prev)) return false
      map.set(id, note)
      return true
    },
    async remove(id, prev) { return matches(id, prev) && map.delete(id) },
  }
}

test('URL names normalize consistently and reserve app endpoints', () => {
  assert.equal(normalizeName(' My day  / PLANS #42   '), 'my-day-plans-42')
  for (const value of ['api', 'health', '', '-hi', 'a'.repeat(81), 'ABC', 'a.b', 'foo--bar']) {
    assert.equal(validName(value), false)
  }
  assert.ok(validName('2026-journal'))
})

test('API accepts exactly one simultaneous write', () => lifecycle(memory(), 'unit-test'))

test('cross-origin requests and preflights are restricted to configured frontend origins', async () => {
  const origin = 'https://notes.example.org'
  assert.throws(() => settings({ FRONTEND_ORIGINS: 'https://*.example.org' }))
  const { base, close } = await serve(memory(), origin)
  const url = base + '/api/notes/test'
  try {
    const headers = { origin, 'Sec-Fetch-Site': 'cross-site' }
    const preflight = await fetch(url, {
      method: 'OPTIONS', headers: { ...headers,
        'Access-Control-Request-Method': 'PUT',
        'Access-Control-Request-Headers': 'content-type,authorization,x-note-revision',
      },
    })
    assert.equal(preflight.status, 204)
    assert.equal(preflight.headers.get('access-control-allow-origin'), origin)
    assert.match(preflight.headers.get('access-control-allow-headers')!, /authorization/i)
    assert.match(preflight.headers.get('access-control-allow-headers')!, /x-note-revision/i)
    assert.match(preflight.headers.get('access-control-allow-methods')!, /DELETE/)
    const read = await fetch(url, { headers })
    assert.equal(read.status, 404)
    assert.equal(read.headers.get('access-control-allow-origin'), origin)
    const denied = await fetch(url, { headers: { origin: origin + '.invalid' } })
    assert.equal(denied.status, 403)
    assert.equal(denied.headers.has('access-control-allow-origin'), false)
    assert.equal((await fetch(base + '/')).status, 404)
  } finally { close() }
})

test('API rejects invalid names, cross-site requests, large or unencrypted bodies', async () => {
  const { base, close } = await serve(memory())
  const url = base + '/api/notes/test'
  try {
    const health = await fetch(base + '/health')
    assert.equal(health.status, 200)
    assert.match(health.headers.get('content-security-policy')!, /frame-ancestors 'none'/)
    assert.equal(health.headers.get('cache-control'), 'no-store')
    assert.equal((await fetch(url + '.bad')).status, 400)
    assert.equal((await fetch(url, { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status, 403)
    for (const [body, expected] of [['{"text":"no"}', 400], ['"'.repeat(1500000), 413], ['{', 400]] as const) {
      const result = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body })
      assert.equal(result.status, expected)
    }
    assert.equal((await fetch(url)).status, 404)
  } finally { close() }
})
