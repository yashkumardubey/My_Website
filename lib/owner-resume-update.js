import { createHash, timingSafeEqual } from 'node:crypto'
import { decodePdf } from './owner-documents.js'
import { hasOwnerLinkKey } from './owner-portal-access.js'

// This temporary operation is disabled unless an expiring production secret
// binds one random token to the SHA-256 of exactly one replacement PDF.
const HEX = /^[a-f0-9]{64}$/
const MAX_TTL = 15 * 60 * 1000

export function resumeDigest(encoded) {
  return createHash('sha256').update(decodePdf(encoded)).digest('hex')
}

export function authorizeResumeReplacement(req, env = process.env, now = Date.now()) {
  if (!hasOwnerLinkKey(req, env)) return false
  const token = req.headers?.['x-owner-resume-update-token']
  const match = /^(\d{13}):([a-f0-9]{64})$/.exec(env.OWNER_RESUME_UPDATE_AUTH || '')
  if (typeof token !== 'string' || !HEX.test(token) || !match) return false
  const expiry = Number(match[1])
  if (expiry <= now || expiry - now > MAX_TTL) return false
  try {
    const digest = resumeDigest(req.body?.resume)
    const verifier = createHash('sha256').update(match[1] + ':' + token + ':' + digest).digest()
    return timingSafeEqual(verifier, Buffer.from(match[2], 'hex'))
  } catch {
    return false
  }
}
