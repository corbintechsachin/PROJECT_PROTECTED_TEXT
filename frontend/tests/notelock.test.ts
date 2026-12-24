import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { normalizeName, validName, maxBytes, type Envelope } from '../src/domain/note'
import { derive, seal, unseal, webCrypto } from '../src/infrastructure/webCrypto'
import { TooLarge, type NoteRepository } from '../src/application/ports'
import { createNotepad } from '../src/application/notepad'
import { decodeTabs, encodeTabs, exportText, tabName } from '../src/domain/tabs'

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

test('use cases hide the key, restore encrypted backups and rotate access after a save', async () => {
  const saved: Envelope[] = []
  let file = ''
  const repo: NoteRepository = {
    async read() { return saved.at(-1) ?? null },
    async write(_name, body, proof) {
      assert.equal(proof?.revision, saved.at(-1)?.revision)
      if (proof) assert.deepEqual(Object.keys(proof).sort(), ['revision', 'token'])
      saved.push(body)
    },
    async remove() { saved.length = 0 },
  }
  const app = createNotepad(repo, webCrypto, (_filename, data) => { file = data })
  const data = [{ text: 'test contents', title: 'Hidden heading' }, { text: 'test two' }]
  const password = 'temporary-backup-test'
  const access = await app.save('sample', data, undefined, password)
  await app.backup(data, access)
  for (const secret of [data[0].title!, ...data.map(t => t.text), access.proof.token, access.proof.revision, password]) {
    assert.equal(file.includes(secret), false)
  }
  assert.deepEqual(await app.restore(file, password), data)
  await assert.rejects(app.restore(file, 'incorrect'))
  await assert.rejects(unseal('sample', JSON.parse(file), password))
  const unnamed = [{ text: 'Original note' }]
  const next = await app.save('sample', unnamed, access)
  assert.notEqual(next.proof.token, access.proof.token)
  await app.backup(unnamed, next)
  assert.deepEqual(await app.restore(file, password), unnamed)
  await assert.rejects(app.save('second', unnamed))
  await assert.rejects(app.save('second', unnamed, undefined, 'short'))
})
