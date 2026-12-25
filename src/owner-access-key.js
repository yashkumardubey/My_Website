// The server accepts only a 256-bit hexadecimal bearer. Legacy randomly
// generated keys are unchanged; passphrases are stretched in the browser.
const HEX_64 = /^[a-f0-9]{64}$/i
const PASSPHRASE = /^[\x20-\x7e]{20,128}$/
export const OWNER_KEY_SALT = 'my-website:owner-access:pbkdf2:v1'
export const OWNER_KEY_ITERATIONS = 600000

export function isOwnerKeyInput(value) {
  if (typeof value !== 'string') return false
  if (HEX_64.test(value.trim())) return true
  return value === value.trim() && PASSPHRASE.test(value)
}

export async function deriveOwnerBearer(value, subtle = globalThis.crypto?.subtle) {
  if (!isOwnerKeyInput(value)) throw new Error('Invalid access key')
  const trimmed = value.trim()
  if (HEX_64.test(trimmed)) return trimmed.toLowerCase()
  if (!subtle) throw new Error('Secure browser cryptography unavailable')
  const encoder = new TextEncoder()
  const secret = await subtle.importKey('raw', encoder.encode(value), 'PBKDF2', false, ['deriveBits'])
  const bits = await subtle.deriveBits({
    name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(OWNER_KEY_SALT),
    iterations: OWNER_KEY_ITERATIONS,
  }, secret, 256)
  return Array.from(new Uint8Array(bits), byte => byte.toString(16).padStart(2, '0')).join('')
}
