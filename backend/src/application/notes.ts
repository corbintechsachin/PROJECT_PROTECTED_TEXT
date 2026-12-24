import type { NoteRepository } from '../domain/NoteRepository.js'
import { isEnvelope, validRevision, validSecret, validName, maxBytes } from '../domain/note.js'

type Digest = (value: string) => string

export class InvalidRequest extends Error {}

function decodedLength(base64: string) {
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0
  return base64.length / 4 * 3 - padding
}

function parseWrite(body: unknown) {
  if (!isEnvelope(body) || !('editHash' in body) || !validSecret(body.editHash) ||
      Object.keys(body).length !== 6 || decodedLength(body.ciphertext) > maxBytes + 16) {
    throw new InvalidRequest()
  }
  const { version, revision, salt, iv, ciphertext, editHash } = body
  return { version, revision, salt, iv, ciphertext, editHash }
}

function condition(revision: unknown, token: unknown, digest: Digest) {
  if (!validRevision(revision) || !validSecret(token)) throw new InvalidRequest()
  return { revision, editHash: digest(token) }
}

export type Notes = ReturnType<typeof noteService>

export function noteService(repo: NoteRepository, digest: Digest) {
  function noteId(name: string) {
    if (!validName(name)) throw new InvalidRequest()
    return digest('notelock:v1:' + name)
  }
  return {
    health: () => repo.ping(),
    read: (name: string) => repo.read(noteId(name)),
    create(name: string, body: unknown) {
      return repo.create(noteId(name), parseWrite(body))
    },
    replace(name: string, body: unknown, revision: unknown, token: unknown) {
      const previous = condition(revision, token, digest)
      const next = parseWrite(body)
      if (previous.revision === next.revision || previous.editHash === next.editHash) throw new InvalidRequest()
      return repo.replace(noteId(name), previous, next)
    },
    remove(name: string, revision: unknown, token: unknown) {
      return repo.remove(noteId(name), condition(revision, token, digest))
    },
  }
}
