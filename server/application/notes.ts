import { createHash } from 'node:crypto'
import type { NoteRepository } from '../domain/NoteRepository.js'
import { isEnvelope, validRevision, validSecret, maxBytes } from '../../shared/note.js'

const digest = (text: string) => createHash('sha256').update(text).digest('hex')
const noteId = (name: string) => digest('notelock:v1:' + name)

export class InvalidRequest extends Error {}

function parseWrite(body: unknown) {
  if (!isEnvelope(body) || !('editHash' in body) || !validSecret(body.editHash) ||
      Object.keys(body).length !== 6 || Buffer.byteLength(body.ciphertext, 'base64') > maxBytes + 16) {
    throw new InvalidRequest()
  }
  const { version, revision, salt, iv, ciphertext, editHash } = body
  return { version, revision, salt, iv, ciphertext, editHash }
}

function condition(revision: unknown, token: unknown) {
  if (!validRevision(revision) || !validSecret(token)) throw new InvalidRequest()
  return { revision, editHash: digest(token) }
}

export function noteService(repo: NoteRepository) {
  return {
    read: (name: string) => repo.read(noteId(name)),
    create(name: string, body: unknown) {
      return repo.create(noteId(name), parseWrite(body))
    },
    replace(name: string, body: unknown, revision: unknown, token: unknown) {
      const previous = condition(revision, token)
      const next = parseWrite(body)
      if (previous.revision === next.revision || previous.editHash === next.editHash) throw new InvalidRequest()
      return repo.replace(noteId(name), previous, next)
    },
    remove(name: string, revision: unknown, token: unknown) {
      return repo.remove(noteId(name), condition(revision, token))
    },
  }
}
