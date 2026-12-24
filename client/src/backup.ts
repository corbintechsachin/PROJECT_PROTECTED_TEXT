import { isEnvelope } from '../../shared/note'
import { seal, unseal } from './crypto'
import type { Key } from './crypto'
import type { NoteTab } from './tabs'

// '/' cannot occur in an address. This keeps portable backups separate from
// server versions. No stored URL, current revision or live edit token is exported.
const context = 'file/backup'

export async function createBackup(tabs: NoteTab[], key: Key) {
  const { body } = await seal(context, tabs, key)
  const { version, ciphertext, iv, salt, revision } = body
  return JSON.stringify({ format: 'notelock-backup', version, ciphertext, iv, salt, revision })
}

export async function readBackup(text: string, password: string) {
  const data = JSON.parse(text)
  if (data?.format !== 'notelock-backup' || !isEnvelope(data)) throw new Error('Invalid backup')
  const { tabs } = await unseal(context, data, password)
  return tabs
}

export function downloadFile(filename: string, contents: string, type: string) {
  const blob = new Blob([contents], { type })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
