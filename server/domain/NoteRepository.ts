import type { Envelope, Write } from '../../shared/note.js'

export interface Condition {
  revision: string
  editHash: string
}

// Each mutation is a single atomic operation, including checking the prior
// revision and credential. False means the precondition no longer holds.
export interface NoteRepository {
  read(id: string): Promise<Envelope | null>
  create(id: string, note: Write): Promise<boolean>
  replace(id: string, expected: Condition, note: Write): Promise<boolean>
  remove(id: string, expected: Condition): Promise<boolean>
  ping(): Promise<void>
}
