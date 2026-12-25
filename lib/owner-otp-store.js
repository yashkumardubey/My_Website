// One bounded state record per permitted owner. Every mutation uses an ETag
// compare-and-swap (or a create-only write), so different Vercel instances
// cannot issue two codes or consume the same code concurrently.
import { timingSafeEqual } from 'node:crypto'

export const OTP_EXPIRY_SECONDS = 600
export const OTP_RESEND_SECONDS = 60
const MAX_ATTEMPTS = 5
const COOLDOWN_MS = OTP_RESEND_SECONDS * 1000
const HOUR_MS = 3_600_000
const HOURLY_LIMIT = 3
const MAX_RETRIES = 8
const DIGEST = /^[0-9a-f]{64}$/
const ID = /^[0-9a-f]{48}$/

function validTime(value) {
  return Number.isSafeInteger(value) && value >= 0
}
function validateState(value) {
  if (!value || value.version !== 1 || !Array.isArray(value.issuedAt) ||
      value.issuedAt.length > HOURLY_LIMIT ||
      value.issuedAt.some((x, index) => !validTime(x) || (index > 0 && x < value.issuedAt[index - 1]))) {
    throw new Error('Invalid private OTP state')
  }
  const challenge = value.challenge
  if (challenge !== null && (!challenge || !ID.test(challenge.id) || !DIGEST.test(challenge.digest) ||
      !validTime(challenge.expiresAt) || !Number.isInteger(challenge.attempts) ||
      challenge.attempts < 0 || challenge.attempts >= MAX_ATTEMPTS)) throw new Error('Invalid private OTP challenge')
  return value
}
const initialState = () => ({ version: 1, issuedAt: [], challenge: null })

export function createOwnerOtpStore({ read, compareAndSwap, clock = Date.now }) {
  async function mutate(identity, update) {
    if (!DIGEST.test(identity)) throw new Error('Invalid private identity')
    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
      const record = await read(identity)
      if (record && (typeof record.etag !== 'string' || !record.etag.length)) throw new Error('Missing private state ETag')
      const state = record ? validateState(record.value) : initialState()
      const { next, result } = update(state, clock())
      if (next === null) return result
      if (await compareAndSwap(identity, record?.etag ?? null, validateState(next))) return result
      // Another invocation wrote first. Re-read the newest state and decide again.
    }
    throw new Error('Concurrent private OTP state update')
  }

  function issueWithRetry(identity, challengeId, digest) {
      if (!ID.test(challengeId) || !DIGEST.test(digest)) throw new Error('Invalid challenge')
      return mutate(identity, (state, now) => {
        const recent = state.issuedAt.filter(time => time > now - HOUR_MS)
        const cooldownUntil = recent.length ? recent.at(-1) + COOLDOWN_MS : now
        const hourUntil = recent.length >= HOURLY_LIMIT ? recent[0] + HOUR_MS : now
        const retryAfter = Math.ceil((Math.max(cooldownUntil, hourUntil) - now) / 1000)
        if (retryAfter > 0) {
          return { next: null, result: { issued: false, retryAfter } }
        }
        const issuedAt = [...recent, now]
        const nextAllowed = Math.max(now + COOLDOWN_MS, issuedAt.length >= HOURLY_LIMIT ? issuedAt[0] + HOUR_MS : now)
        return {
          next: {
            version: 1, issuedAt,
            // Issuing a new challenge revokes the previous one.
            challenge: { id: challengeId, digest, expiresAt: now + OTP_EXPIRY_SECONDS * 1000, attempts: 0 },
          },
          result: { issued: true, retryAfter: Math.ceil((nextAllowed - now) / 1000) },
        }
      })
  }
  return {
    async issue(identity, challengeId, digest) {
      return (await issueWithRetry(identity, challengeId, digest)).issued
    },
    issueWithRetry,
    verify(identity, challengeId, digest) {
      if (!ID.test(challengeId) || !DIGEST.test(digest)) return Promise.resolve(false)
      return mutate(identity, (state, now) => {
        const challenge = state.challenge
        if (!challenge || challenge.id !== challengeId || challenge.expiresAt <= now) {
          return { next: null, result: false }
        }
        const matches = timingSafeEqual(Buffer.from(challenge.digest, 'hex'), Buffer.from(digest, 'hex'))
        const attempts = challenge.attempts + 1
        return {
          next: { ...state, challenge: matches || attempts >= MAX_ATTEMPTS ? null : { ...challenge, attempts } },
          result: matches,
        }
      })
    },
    revoke(identity, challengeId) {
      return mutate(identity, state => state.challenge?.id === challengeId
        ? { next: { ...state, challenge: null }, result: true }
        : { next: null, result: false })
    },
  }
}
