import { once } from 'node:events'
import { strict as assert } from 'node:assert'
import type { NoteRepository } from '../server/domain/NoteRepository.js'
import { makeApp } from '../server/presentation/app.js'
import { derive, randomHex, seal, unseal } from '../client/src/crypto.js'
import type { Access } from '../client/src/crypto.js'
import type { Write } from '../shared/note.js'

export async function serve(repo: NoteRepository) {
  const server = makeApp(repo).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const addr = server.address()
  if (!addr || typeof addr === 'string') throw Error()
  const base = 'http://127.0.0.1:' + addr.port
  return { base, close: () => server.close() }
}

export async function lifecycle(repo: NoteRepository, name: string) {
  const { base, close } = await serve(repo)
  const url = base + '/api/notes/' + name
  function mutate(method: string, note?: Write, access?: Access) {
    const headers = new Headers({ 'Content-Type': 'application/json' })
    if (access) {
      headers.set('Authorization', 'Bearer ' + access.token)
      headers.set('X-Note-Revision', access.revision)
    }
    return fetch(url, { method, headers, body: JSON.stringify(note) }).then(r => r.status)
  }
  try {
    const secret = randomHex(20)
    const tabs = [{ text: 'Testing two tabs\nこんにちは', title: 'Private project 🗃️' }, { text: 'private text 📝' }]
    const initial = await seal(name, tabs, await derive(secret))
    const { body, access } = initial
    assert.equal((await fetch(url)).status, 404)
    const createResults = await Promise.all([mutate('POST', body), mutate('POST', body)])
    assert.deepEqual(createResults.sort(), [204, 409])
    const returned = await (await fetch(url)).json()
    assert.equal(returned.editHash, undefined)
    assert.equal(returned._id, undefined)
    assert.equal(returned.token, undefined)
    assert.ok(!JSON.stringify(returned).includes(tabs[1].text))
    assert.ok(!JSON.stringify(returned).includes(tabs[0].title!))
    assert.deepEqual((await unseal(name, returned, secret)).tabs, tabs)
    const fake = { ...access, token: randomHex(32) }
    const nextPassword = randomHex(20)
    const updatedTabs = [{ text: 'new text', title: 'Renamed project' }]
    const changed = await seal(name, updatedTabs, await derive(nextPassword))
    assert.equal(await mutate('PUT', changed.body, fake), 409)
    assert.equal(await mutate('DELETE', undefined, fake), 409)
    assert.equal(await mutate('DELETE'), 400)
    assert.equal(await mutate('PUT', { ...changed.body, password: secret }, access), 400)
    const races = await Promise.all([mutate('PUT', changed.body, access), mutate('PUT', changed.body, access)])
    assert.deepEqual(races.sort(), [204, 409])
    assert.equal(await mutate('DELETE', undefined, access), 409)
    const latest = await (await fetch(url)).json()
    await assert.rejects(unseal(name, latest, secret))
    assert.deepEqual((await unseal(name, latest, nextPassword)).tabs, updatedTabs)
    assert.equal(await mutate('DELETE', undefined, changed.access), 204)
    assert.equal((await fetch(url)).status, 404)
  } finally {
    close()
  }
}
