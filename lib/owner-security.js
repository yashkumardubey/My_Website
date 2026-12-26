// Server-only, bounded persistent abuse controls. No attacker-controlled path
// or raw IP, email, bearer, cookie or OTP is stored or logged.
import { createHmac } from 'node:crypto'
import { isIP } from 'node:net'
import { ipKeyGenerator } from 'express-rate-limit'

const LIMITS = Object.freeze({
  invalid: { max: 5, windowMs: 600_000, blockMs: 900_000 },
  authorized: { max: 30, windowMs: 60_000, blockMs: 60_000 },
})
const MAX_ENTRIES = 16
const ALERT_INTERVAL = 3_600_000
const KEY = /^[a-f0-9]{64}$/
const SLOT = /^[a-f0-9]{2}$/

export function ownerPortalDisabled(env = process.env) {
  // Only an unset or explicit false value permits access; fail closed on typos.
  return env.OWNER_PORTAL_DISABLED !== undefined && env.OWNER_PORTAL_DISABLED !== 'false'
}

export function sourceFingerprint(req, secret, env = process.env) {
  // Vercel overwrites its own forwarded-IP headers. On a standalone server
  // trust only the connection address, not arbitrary forwarding headers.
  const raw = env.VERCEL === '1' ? req.headers?.['x-vercel-forwarded-for'] : req.socket?.remoteAddress
  let ip = typeof raw === 'string' && raw.length <= 64 && isIP(raw) ? raw : 'unknown'
  if (ip.toLowerCase().startsWith('::ffff:') && isIP(ip.slice(7)) === 4) ip = ip.slice(7)
  const key = ip === 'unknown' ? ip : ipKeyGenerator(ip, 64)
  return createHmac('sha256', secret).update('owner-security-source-v1:' + key).digest('hex')
}

function validTime(v) { return Number.isSafeInteger(v) && v >= 0 }
function validate(value, limit) {
  if (!value || value.version !== 1 || !Array.isArray(value.entries) || value.entries.length > MAX_ENTRIES) {
    throw new Error('Invalid private security state')
  }
  const seen = new Set()
  for (const e of value.entries) {
    if (!e || typeof e.key !== 'string' || !KEY.test(e.key) || seen.has(e.key) ||
        !validTime(e.startedAt) || !validTime(e.lastAt) || !validTime(e.blockedUntil) ||
        e.lastAt < e.startedAt || !Number.isInteger(e.count) || e.count < 1 || e.count > limit.max) {
      throw new Error('Invalid private security entry')
    }
    seen.add(e.key)
  }
  return value.entries
}

// The caller supplies a durable atomic mutation operation. Both lanes are
// separate so an anonymous attacker cannot exhaust the verified owner's lane.
export function createOwnerSecurity({ mutate, clock = Date.now }) {
  async function attempt(lane, key) {
    if (!Object.hasOwn(LIMITS, lane) || typeof key !== 'string' || !KEY.test(key)) throw new Error('Invalid security identity')
    const slot = key.slice(0, 2)
    if (!SLOT.test(slot)) throw new Error('Invalid security slot')
    const limit = LIMITS[lane]
    return mutate(lane + '/' + slot, value => {
      const now = clock()
      const old = value === null ? [] : validate(value, limit)
      // Expired entries are discarded on the next mutation, never active blocks.
      const entries = old.filter(e => e.blockedUntil > now || e.startedAt + limit.windowMs > now)
      const i = entries.findIndex(e => e.key === key)
      let e = i < 0 ? null : entries[i]
      if (e?.blockedUntil > now) {
        return { next: null, result: { allowed: false, blocked: true, alert: false, retryAfter: Math.max(1, Math.ceil((e.blockedUntil - now) / 1000)) } }
      }
      if (e && (e.blockedUntil || e.startedAt + limit.windowMs <= now)) {
        entries.splice(i, 1)
        e = null
      }
      if (!e) {
        if (entries.length >= MAX_ENTRIES) {
          // Bound storage cardinality without evicting active blocks.
          return { next: null, result: { allowed: false, blocked: true, alert: false, retryAfter: Math.ceil(limit.windowMs / 1000) } }
        }
        e = { key, startedAt: now, lastAt: now, blockedUntil: 0, count: 0 }
        entries.push(e)
      } else {
        e = { ...e }
        entries[i] = e
      }
      e.count += 1
      e.lastAt = now
      if (e.count >= limit.max) e.blockedUntil = now + limit.blockMs
      // The final counted authorized request is allowed; subsequent requests
      // are blocked. Invalid authentication never grants access.
      return { next: { version: 1, entries }, result: {
        allowed: lane === 'authorized' || !e.blockedUntil,
        blocked: Boolean(e.blockedUntil),
        alert: Boolean(e.blockedUntil),
        retryAfter: e.blockedUntil ? Math.ceil(limit.blockMs / 1000) : 0,
      } }
    })
  }
  async function claimAlert() {
    return mutate('alert', value => {
      const now = clock()
      if (value !== null && (value.version !== 1 || !validTime(value.lastAt))) throw new Error('Invalid private security alert')
      if (value !== null && value.lastAt + ALERT_INTERVAL > now) return { next: null, result: false }
      return { next: { version: 1, lastAt: now }, result: true }
    })
  }
  return { attempt, claimAlert }
}
