import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

const HEX_64 = /^[a-f0-9]{64}$/
export const OWNER_SESSION_COOKIE = '__Secure-owner-portal'
export const OWNER_SESSION_SECONDS = 1800
const COOKIE_ATTRIBUTES = 'Path=/api/owner-documents; HttpOnly; Secure; SameSite=Strict'

function digestFor(env) {
  const stored = env.OWNER_PORTAL_KEY_HASH || ''
  return HEX_64.test(stored) ? stored : null
}
function equalHex(a, b) {
  return HEX_64.test(a) && HEX_64.test(b) && timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'))
}
function cookieValue(req) {
  const header = req.headers?.cookie
  if (typeof header !== 'string') return null
  const prefix = OWNER_SESSION_COOKIE + '='
  const values = header.split(';').map(s => s.trim()).filter(s => s.startsWith(prefix))
  return values.length === 1 ? values[0].slice(prefix.length) : null
}
function sign(stored, value) {
  return createHmac('sha256', Buffer.from(stored, 'hex')).update('owner-portal-session:' + value).digest('hex')
}

export function hasOwnerLinkKey(req, env = process.env) {
  const stored = digestFor(env)
  const header = req.headers?.authorization
  const match = typeof header === 'string' && /^Bearer ([a-f0-9]{64})$/.exec(header)
  if (!match || !stored) return false
  return equalHex(createHash('sha256').update(match[1], 'utf8').digest('hex'), stored)
}

// A link key can establish a short, signed browser session. The original bearer
// is never stored in a cookie or written to browser storage.
export function createOwnerSessionCookie(env = process.env, now = Date.now()) {
  const stored = digestFor(env)
  if (!stored) throw new Error('Private access is not configured')
  const expires = Math.floor(now / 1000) + OWNER_SESSION_SECONDS
  const value = 'v1.' + expires + '.' + randomBytes(16).toString('hex')
  return OWNER_SESSION_COOKIE + '=' + value + '.' + sign(stored, value) + '; Max-Age=' + OWNER_SESSION_SECONDS + '; ' + COOKIE_ATTRIBUTES
}
export function clearOwnerSessionCookie() {
  return OWNER_SESSION_COOKIE + '=; Max-Age=0; ' + COOKIE_ATTRIBUTES
}
export function hasOwnerPortalAccess(req, env = process.env, now = Date.now()) {
  // An explicitly supplied invalid link never silently falls back to a cookie.
  if (req.headers?.authorization !== undefined) return hasOwnerLinkKey(req, env)
  const stored = digestFor(env)
  const token = cookieValue(req)
  if (!stored || !token) return false
  const match = /^(v1\.(\d{1,12})\.[a-f0-9]{32})\.([a-f0-9]{64})$/.exec(token)
  if (!match) return false
  const expires = Number(match[2])
  const current = Math.floor(now / 1000)
  if (!Number.isSafeInteger(expires) || expires <= current || expires > current + OWNER_SESSION_SECONDS) return false
  return equalHex(sign(stored, match[1]), match[3])
}
