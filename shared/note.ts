// The server and browser agree on a versioned wire format. The encrypted payload
// contains the tabs and a fresh, random edit secret for the next write.
export interface Envelope {
  version: 1
  salt: string
  iv: string
  ciphertext: string
  revision: string
}

export interface Write extends Envelope {
  editHash: string
}

export const maxBytes = 1024 * 1024
export const maxTabs = 50
export const reserved = new Set(['api', 'health', 'assets', 'src', 'public', 'node-modules', 'server'])

export function normalizeName(input: string) {
  return input.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

export function validName(name: string) {
  return name.length > 0 && name.length <= 80 && !reserved.has(name) && normalizeName(name) === name
}

export function validRevision(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{32}$/.test(value)
}

export function validSecret(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
}

export function isEnvelope(value: unknown): value is Envelope {
  if (!value || typeof value !== 'object') return false
  const note = value as Partial<Envelope>
  return note.version === 1 && validRevision(note.revision) &&
    typeof note.salt === 'string' && /^[a-f0-9]{32}$/.test(note.salt) &&
    typeof note.iv === 'string' && /^[a-f0-9]{24}$/.test(note.iv) &&
    typeof note.ciphertext === 'string' &&
    note.ciphertext.length >= 100 && note.ciphertext.length <= 4 * Math.ceil((maxBytes + 16) / 3) &&
    note.ciphertext.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(note.ciphertext)
}
