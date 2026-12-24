import type { Envelope, Write } from '../domain/note'
import type { NoteTab } from '../domain/tabs'

export class Conflict extends Error {}
export class RateLimit extends Error {}
export class TooLarge extends Error {}

export interface Proof {
  token: string
  revision: string
}

// The encryption key is captured by the adapter. It never crosses the HTTP port.
export type Encrypt = (name: string, tabs: NoteTab[]) => Promise<{ body: Write, proof: Proof }>
export interface Access {
  proof: Proof
  encrypt: Encrypt
}

export interface Cipher {
  randomHex(bytes: number): string
  withPassword(password: string): Promise<Encrypt>
  unlock(name: string, note: Envelope, password: string): Promise<{ tabs: NoteTab[], access: Access }>
}

export interface NoteRepository {
  read(name: string): Promise<Envelope | null>
  write(name: string, note: Write, previous?: Proof): Promise<void>
  remove(name: string, previous: Proof): Promise<void>
}

export type Download = (filename: string, contents: string, type: string) => void
