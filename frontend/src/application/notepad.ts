import { isEnvelope, validName } from '../domain/note'
import { exportText, type NoteTab } from '../domain/tabs'
import type { Access, Cipher, Download, NoteRepository } from './ports'

// This context cannot be a web address. Portable backups contain a fresh
// credential, never the current note's URL or edit permission.
const backupContext = 'file/backup'

export type Notepad = ReturnType<typeof createNotepad>

export function createNotepad(repo: NoteRepository, cipher: Cipher, download: Download) {
  return {
    randomName: () => cipher.randomHex(8),
    load: (name: string) => repo.read(name),
    unlock: cipher.unlock,

    async save(name: string, tabs: NoteTab[], previous?: Access, password?: string): Promise<Access> {
      if (!validName(name)) throw new Error('Invalid note name')
      if (password !== undefined && password.trim().length < 10) throw new Error('Password is too short')
      const encrypt = password !== undefined ? await cipher.withPassword(password) : previous?.encrypt
      if (!encrypt) throw new Error('Password required')
      const { body, proof } = await encrypt(name, tabs)
      await repo.write(name, body, previous?.proof)
      return { encrypt, proof }
    },

    remove: (name: string, access: Access) => repo.remove(name, access.proof),

    exportText(name: string, tabs: NoteTab[]) {
      download(name + '.txt', exportText(tabs), 'text/plain;charset=utf-8')
    },

    async backup(tabs: NoteTab[], access: Access) {
      const { body } = await access.encrypt(backupContext, tabs)
      const { version, ciphertext, iv, salt, revision } = body
      const contents = JSON.stringify({ format: 'notelock-backup', version, ciphertext, iv, salt, revision })
      download('backup-' + new Date().toISOString().slice(0, 10) + '.notelock', contents, 'application/json')
    },

    async restore(contents: string, password: string) {
      const data = JSON.parse(contents)
      if (data?.format !== 'notelock-backup' || !isEnvelope(data)) throw new Error('Invalid backup')
      const { tabs } = await cipher.unlock(backupContext, data, password)
      return tabs
    },
  }
}
