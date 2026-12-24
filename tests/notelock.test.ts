import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import type { Condition, NoteRepository } from '../server/domain/NoteRepository.js'
import { normalizeName, validName, maxBytes } from '../shared/note.js'
import type { Write } from '../shared/note.js'
import { derive, seal, unseal, TooLarge } from '../client/src/crypto.js'
import { lifecycle, serve } from './helpers.js'
import { createBackup, readBackup } from '../client/src/backup.js'
import { decodeTabs, encodeTabs, exportText, tabName } from '../client/src/tabs.js'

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

test('browser encryption binds address and revision, randomizes each save and detects tampering', async () => {
  const key = await derive('mock-passphrase')
  const { body, access } = await seal('one', [{ text: 'hello' }], key)
  const other = await seal('one', [{ text: 'hello' }], key)
  assert.notEqual(body.iv, other.body.iv)
  assert.notEqual(body.ciphertext, other.body.ciphertext)
  assert.notEqual(body.editHash, other.body.editHash)
  assert.equal(JSON.stringify(body).includes(access.token), false)
  await assert.rejects(unseal('two', body, 'mock-passphrase'))
  await assert.rejects(unseal('one', { ...body, revision: other.body.revision }, 'mock-passphrase'))
  await assert.rejects(unseal('one', { ...body, iv: other.body.iv }, 'mock-passphrase'))
  await assert.rejects(seal('one', [{ text: 'x'.repeat(maxBytes) }], key), TooLarge)
})

test('existing notes keep their first-line names until renamed, without changing note text', async () => {
  const legacy = ['\nOriginal heading\nOther text', '', 'Third tab']
  const tabs = decodeTabs(legacy)
  assert.deepEqual(JSON.parse(JSON.stringify(encodeTabs(tabs))), { tabs: legacy })
  assert.equal(tabName(tabs[0], 0), 'Original heading')
  assert.equal(tabName(tabs[1], 1), 'Tab 2')
  const password = 'tabs-only-test'
  const key = await derive(password)
  const old = await seal('legacy', tabs, key)
  assert.deepEqual((await unseal('legacy', old.body, password)).tabs, tabs)
  const renamed = [{ ...tabs[0], title: 'Travel ✈️' }, { ...tabs[1], title: 'Empty tab' }, tabs[2]]
  assert.equal(tabName({ ...renamed[0], text: 'New first line' }, 0), 'Travel ✈️')
  assert.deepEqual(encodeTabs(renamed).tabs, legacy)
  assert.equal(exportText(renamed).startsWith('Travel ✈️\n\n' + legacy[0]), true)
  assert.equal(tabName({ text: renamed[0].text }, 0), 'Original heading')
  assert.throws(() => decodeTabs(legacy, ['wrong length']))
  assert.throws(() => decodeTabs(legacy, [false, 'title', '']))
  assert.throws(() => decodeTabs(legacy, ['multi\nline', '', '']))
})

test('API and browser round trip with simultaneous writes', () => lifecycle(memory(), 'unit-test'))

test('encrypted backup preserves tabs, omits live edit permission and requires the original password', async () => {
  const key = await derive('temporary-backup-test')
  const data = [{ text: 'test contents', title: 'Hidden heading' }, { text: 'test two' }]
  const { access } = await seal('sample', data, key)
  const file = await createBackup(data, access)
  for (const secret of [data[0].title!, ...data.map(t => t.text), access.token, access.revision]) assert.equal(file.includes(secret), false)
  assert.deepEqual(await readBackup(file, 'temporary-backup-test'), data)
  await assert.rejects(readBackup(file, 'incorrect'))
  await assert.rejects(unseal('sample', JSON.parse(file), 'temporary-backup-test'))
  const unnamed = [{ text: 'Original note' }]
  const oldFormat = await createBackup(unnamed, access)
  assert.deepEqual(await readBackup(oldFormat, 'temporary-backup-test'), unnamed)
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
