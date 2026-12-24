import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { test } from 'node:test'
import ts from 'typescript'

const allowed = new Map([
  ['domain', ['domain']],
  ['application', ['domain', 'application']],
  ['infrastructure', ['domain', 'application', 'infrastructure']],
  ['presentation', ['domain', 'application', 'presentation']],
])

test('the core stays framework-free and adapters depend inward', () => {
  const root = resolve('src')
  for (const file of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
    if (!/\.tsx?$/.test(file)) continue
    const layer = file.split(sep)[0]
    const targets = allowed.get(layer)
    const path = join(root, file)
    for (const { fileName: specifier } of ts.preProcessFile(readFileSync(path, 'utf8')).importedFiles) {
      const message = file + ' must not import ' + specifier
      if (!specifier.startsWith('.')) {
        assert.ok(layer !== 'domain' && layer !== 'application', message)
        continue
      }
      const target = relative(root, resolve(dirname(path), specifier)).split(sep)[0]
      assert.notEqual(target, '..', message)
      // Only entry points directly under src may wire adapters together.
      if (targets) assert.ok(targets.includes(target), message)
    }
  }
})
