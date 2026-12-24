import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { randomUUID } from 'node:crypto'
import { createNotepad } from '../src/application/notepad'
import { Conflict } from '../src/application/ports'
import { httpNotes } from '../src/infrastructure/httpNotes'
import { webCrypto } from '../src/infrastructure/webCrypto'

test('standalone frontend encrypts, opens, updates, changes password and deletes over HTTP', async () => {
  const origin = process.env.TEST_FRONTEND_ORIGIN || 'http://localhost:3000'
  const url = process.env.TEST_API_URL || 'http://localhost:4000'
  const repo = httpNotes(url, async (uri, options) => {
    const headers = new Headers(options?.headers)
    headers.set('Origin', origin)
    const response = await fetch(uri, { ...options, headers })
    assert.equal(response.headers.get('access-control-allow-origin'), origin)
    return response
  })
  const app = createNotepad(repo, webCrypto, () => {})
  const name = 'integration-' + randomUUID()
  const password = randomUUID()
  const tabs = [{ text: 'Testing two tabs\nこんにちは', title: 'Private project 🗃️' }, { text: 'private text 📝' }]
  assert.equal(await app.load(name), null)
  let access = await app.save(name, tabs, undefined, password)
  try {
    const stored = await app.load(name)
    assert.ok(stored)
    for (const secret of [password, tabs[0].title!, tabs[1].text, access.proof.token]) {
      assert.equal(JSON.stringify(stored).includes(secret), false)
    }
    const opened = await app.unlock(name, stored, password)
    assert.deepEqual(opened.tabs, tabs)
    const updated = [{ text: 'new text', title: 'Renamed project' }]
    access = await app.save(name, updated, opened.access)
    await assert.rejects(app.save(name, tabs, opened.access), Conflict)
    const replacement = randomUUID()
    access = await app.save(name, updated, access, replacement)
    const latest = await app.load(name)
    assert.ok(latest)
    await assert.rejects(app.unlock(name, latest, password))
    assert.deepEqual((await app.unlock(name, latest, replacement)).tabs, updated)
  } finally {
    await app.remove(name, access)
  }
  assert.equal(await app.load(name), null)
})
