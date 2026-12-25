import { createHash, timingSafeEqual } from 'node:crypto'

// Only a digest of the random private link key is stored on the server. Missing,
// malformed or incorrect keys are indistinguishable from a non-existent route.
export function hasOwnerPortalAccess(req, env = process.env) {
  const stored = env.OWNER_PORTAL_KEY_HASH || ''
  const header = req.headers?.authorization
  const match = typeof header === 'string' && /^Bearer ([a-f0-9]{64})$/.exec(header)
  if (!match || !/^[a-f0-9]{64}$/.test(stored)) return false
  return timingSafeEqual(createHash('sha256').update(match[1], 'utf8').digest(), Buffer.from(stored, 'hex'))
}
