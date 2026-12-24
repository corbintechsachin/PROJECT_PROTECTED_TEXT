import { isEnvelope, maxBytes, maxTabs, validSecret } from '../domain/note'
import type { Envelope, Write } from '../domain/note'
import { decodeTabs, encodeTabs, type NoteTab } from '../domain/tabs'
import { TooLarge, type Cipher, type Encrypt } from '../application/ports'

export interface Key {
  key: CryptoKey
  salt: string
}

export interface Access extends Key {
  token: string
  revision: string
}

const encoder = new TextEncoder()

const hex = (bytes: Uint8Array) => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
export const randomHex = (count: number) => hex(crypto.getRandomValues(new Uint8Array(count)))
const fromHex = (value: string) => Uint8Array.from(value.match(/../g)!, pair => parseInt(pair, 16))

function base64(bytes: Uint8Array) {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  }
  return btoa(binary)
}

function params(name: string, revision: string, iv: string) {
  // Bind each version to its address, so a ciphertext cannot be moved to another URL.
  return {
    name: 'AES-GCM', iv: fromHex(iv), tagLength: 128,
    additionalData: encoder.encode('notelock:v1:' + name + ':' + revision),
  }
}

export async function derive(password: string, salt = randomHex(16)): Promise<Key> {
  const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey'])
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: fromHex(salt), iterations: 600_000, hash: 'SHA-256' },
    material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  )
  return { key, salt }
}

export async function seal(name: string, tabs: NoteTab[], { key, salt }: Key) {
  const token = randomHex(32)
  const revision = randomHex(16)
  const iv = randomHex(12)
  const plaintext = encoder.encode(JSON.stringify({ ...encodeTabs(tabs), token }))
  if (plaintext.length > maxBytes || !tabs.length || tabs.length > maxTabs) throw new TooLarge()
  const encrypted = await crypto.subtle.encrypt(params(name, revision, iv), key, plaintext)
  const editHash = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(token))))
  const body: Write = { version: 1, ciphertext: base64(new Uint8Array(encrypted)), salt, iv, revision, editHash }
  const access: Access = { key, salt, revision, token }
  return { body, access }
}

export async function unseal(name: string, note: Envelope, password: string) {
  if (!isEnvelope(note)) throw new Error('Unreadable note')
  const { salt, revision, iv } = note
  const { key } = await derive(password, salt)
  const bytes = Uint8Array.from(atob(note.ciphertext), c => c.charCodeAt(0))
  const plaintext = await crypto.subtle.decrypt(params(name, revision, iv), key, bytes)
  const { tabs, titles, token } = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(plaintext))
  if (!validSecret(token) || !Array.isArray(tabs) || !tabs.length || tabs.length > maxTabs ||
      !tabs.every(tab => typeof tab === 'string')) throw new Error('Unreadable contents')
  const access: Access = { key, salt, revision, token }
  return { tabs: decodeTabs(tabs, titles), access }
}

// A session exposes an encryption operation and a one-use write proof. The
// underlying non-exportable key stays in this adapter.
function encryptor(key: Key): Encrypt {
  return async (name, tabs) => {
    const { body, access } = await seal(name, tabs, key)
    return { body, proof: { token: access.token, revision: access.revision } }
  }
}

export const webCrypto: Cipher = {
  randomHex,
  async withPassword(password) {
    return encryptor(await derive(password))
  },
  async unlock(name, note, password) {
    const { tabs, access } = await unseal(name, note, password)
    const { key, salt, token, revision } = access
    return { tabs, access: { encrypt: encryptor({ key, salt }), proof: { token, revision } } }
  },
}
