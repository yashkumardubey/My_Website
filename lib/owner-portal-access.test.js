import { createHash, webcrypto } from 'node:crypto'
import { deriveOwnerBearer } from '../src/owner-access-key.js'
import { describe, expect, it, vi } from 'vitest'
import { hasOwnerPortalAccess, createOwnerSessionCookie, OWNER_SESSION_SECONDS, OWNER_SESSION_COOKIE } from './owner-portal-access.js'
import handler from '../api/owner-documents.js'

const guard = vi.hoisted(() => ({
  attempt: vi.fn(async () => ({ allowed: true, blocked: false, alert: false })),
  claimAlert: vi.fn(async () => false),
}))
vi.mock('./owner-blob-store.js', () => ({ createOwnerBlobStore: () => ({ security: guard }) }))
const smtp = vi.hoisted(() => vi.fn(async options => ({ accepted: [options.to] })))
vi.mock('nodemailer', () => ({ default: { createTransport: () => ({ sendMail: smtp }) } }))
function configureOwner() {
  vi.stubEnv('OWNER_PORTAL_KEY_HASH', env.OWNER_PORTAL_KEY_HASH)
  vi.stubEnv('OWNER_DOWNLOAD_EMAILS', 'owner1@gmail.com,owner2@gmail.com')
  vi.stubEnv('OWNER_DOWNLOAD_SECRET', '1'.repeat(64))
  vi.stubEnv('OWNER_PORTAL_DISABLED', 'false')
  vi.stubEnv('OWNER_MAIL_PROVIDER', 'gmail')
  vi.stubEnv('GMAIL_USER', 'sender@gmail.com')
  vi.stubEnv('GMAIL_APP_PASSWORD', 'synthetic-test-only')
  smtp.mockClear()
  guard.attempt.mockReset().mockResolvedValue({ allowed: true, blocked: false, alert: false })
  guard.claimAlert.mockReset().mockResolvedValue(false)
}

const key = 'f'.repeat(64)
const env = { OWNER_PORTAL_KEY_HASH: createHash('sha256').update(key).digest('hex') }
const req = (value, body = { action: 'open' }, method = 'POST') => ({
  method, body, headers: { 'content-type': 'application/json', ...(value ? { authorization: value } : {}) },
})
function response() {
  const result = { headers: {} }
  const res = {
    setHeader(name, value) { result.headers[name] = value },
    status(status) { result.status = status; return this },
    json(data) { result.data = data; return this },
  }
  return { res, result }
}

describe('private entry key', () => {
  it('requires exact high-entropy key and valid server digest', () => {
    expect(hasOwnerPortalAccess(req('Bearer ' + key), env)).toBe(true)
    expect(hasOwnerPortalAccess(req(), env)).toBe(false)
    expect(hasOwnerPortalAccess(req('Bearer ' + 'a'.repeat(64)), env)).toBe(false)
    expect(hasOwnerPortalAccess(req('Bearer ' + key), {})).toBe(false)
    expect(hasOwnerPortalAccess(req('Bearer ' + key), { OWNER_PORTAL_KEY_HASH: key })).toBe(false)
  })
  it('verifies a derived custom passphrase only against its privately configured digest', async () => {
    const phrase = 'Synthetic-Custom-Password-123!'
    const bearer = await deriveOwnerBearer(phrase, webcrypto.subtle)
    const verifier = { OWNER_PORTAL_KEY_HASH: createHash('sha256').update(bearer, 'utf8').digest('hex') }
    expect(hasOwnerPortalAccess(req('Bearer ' + bearer), verifier)).toBe(true)
    expect(hasOwnerPortalAccess(req('Bearer ' + phrase), verifier)).toBe(false)
    expect(hasOwnerPortalAccess(req('Bearer ' + bearer), env)).toBe(false)
    const wrong = await deriveOwnerBearer(phrase.toLowerCase(), webcrypto.subtle)
    expect(hasOwnerPortalAccess(req('Bearer ' + wrong), verifier)).toBe(false)
    await expect(deriveOwnerBearer('too-short', webcrypto.subtle)).rejects.toThrow('Invalid access key')
  })
  it('allows only a valid short-lived signed HttpOnly cookie, rejecting expired, modified and rotated sessions', () => {
    const now = 1_800_000_000_000
    const setCookie = createOwnerSessionCookie(env, now)
    expect(setCookie).toContain('HttpOnly; Secure; SameSite=Strict')
    expect(setCookie).not.toContain(key)
    const cookie = setCookie.split(';')[0]
    const cookieReq = { headers: { cookie } }
    expect(hasOwnerPortalAccess(cookieReq, env, now)).toBe(true)
    expect(hasOwnerPortalAccess(cookieReq, env, now + OWNER_SESSION_SECONDS * 1000)).toBe(false)
    expect(hasOwnerPortalAccess({ headers: { cookie: cookie + '0' } }, env, now)).toBe(false)
    expect(hasOwnerPortalAccess({ headers: { cookie: cookie + '; ' + cookie } }, env, now)).toBe(false)
    expect(hasOwnerPortalAccess({ headers: { cookie, authorization: 'Bearer ' + 'a'.repeat(64) } }, env, now)).toBe(false)
    expect(hasOwnerPortalAccess(cookieReq, { OWNER_PORTAL_KEY_HASH: '3'.repeat(64) }, now)).toBe(false)
  })

  it('establishes a session from the link, resumes without a bearer, and clears the cookie on close', async () => {
    configureOwner()
    try {
      const first = response()
      await handler(req('Bearer ' + key), first.res)
      expect(first.result.status).toBe(200)
      const cookie = first.result.headers['Set-Cookie'].split(';')[0]
      expect(cookie.startsWith(OWNER_SESSION_COOKIE + '=')).toBe(true)
      const resumed = response()
      const cookieReq = req(null)
      cookieReq.headers.cookie = cookie
      await handler(cookieReq, resumed.res)
      expect(resumed.result.status).toBe(200)
      expect(resumed.result.headers['Set-Cookie']).toBeUndefined()
      const closed = response()
      await handler({...cookieReq, body:{action:'close'}}, closed.res)
      expect(closed.result.status).toBe(200)
      expect(closed.result.headers['Set-Cookie']).toContain('Max-Age=0')
    } finally { vi.unstubAllEnvs() }
  })
  it('returns generic 404 for anonymous probes without invoking persistent security or mail', async () => {
    configureOwner()
    try {
      for (const body of [{ action: 'open' }, { action: 'request', email: 'owner@gmail.com', document: 'both' }, { action: 'verify' }]) {
        const { res, result } = response()
        await handler(req(null, body), res)
        expect(result).toMatchObject({ status: 404, data: { error: 'Not found.' }, headers: { 'Cache-Control': 'no-store' } })
      }
      expect(guard.attempt).not.toHaveBeenCalled()
      const { res, result } = response()
      await handler(req('Bearer ' + key), res)
      expect(result).toMatchObject({ status: 200, data: { success: true }, headers: { 'Cache-Control': 'no-store' } })
      expect(guard.attempt).toHaveBeenCalledWith('authorized', expect.stringMatching(/^[a-f0-9]{64}$/))
    } finally { vi.unstubAllEnvs() }
  })
  it('enforces blocks before private mail or session creation, and fails closed if storage is unavailable', async () => {
    configureOwner()
    try {
      guard.attempt.mockResolvedValue({ allowed: false, blocked: true, alert: false, retryAfter: 90 })
      for (const bearer of ['Bearer ' + key, 'Bearer ' + 'a'.repeat(64)]) {
        const { res, result } = response()
        await handler(req(bearer), res)
        expect(result.status).toBe(429)
        expect(result.headers['Retry-After']).toBe('90')
        expect(result.headers['Set-Cookie']).toBeUndefined()
      }
      guard.attempt.mockRejectedValue(new Error('synthetic storage failure'))
      let r = response()
      await handler(req('Bearer ' + key), r.res)
      expect(r.result.status).toBe(503)
      r = response()
      await handler(req('Bearer ' + 'a'.repeat(64)), r.res)
      expect(r.result.status).toBe(404)
    } finally { vi.unstubAllEnvs() }
  })
  it('sends only a globally reserved security alert to a configured owner, never the supplied recipient', async () => {
    configureOwner()
    guard.attempt.mockResolvedValue({ allowed: false, blocked: true, alert: true, retryAfter: 900 })
    guard.claimAlert.mockResolvedValueOnce(true).mockResolvedValue(false)
    try {
      for (let i = 0; i < 2; i++) {
        const { res, result } = response()
        await handler(req('Bearer ' + 'a'.repeat(64), { action: 'request', email: 'attacker@example.com', code: '12345678' }), res)
        expect(result.status).toBe(429)
      }
      expect(smtp).toHaveBeenCalledTimes(1)
      expect(smtp.mock.calls[0][0]).toMatchObject({ to: 'owner1@gmail.com', subject: 'Private document portal security alert' })
      expect(JSON.stringify(smtp.mock.calls[0][0])).not.toContain('attacker@example.com')
      expect(JSON.stringify(smtp.mock.calls[0][0])).not.toContain('12345678')
    } finally { vi.unstubAllEnvs() }
  })
  it('emergency disable denies valid and invalid access without a storage request', async () => {
    configureOwner()
    vi.stubEnv('OWNER_PORTAL_DISABLED', 'true')
    try {
      for (const bearer of ['Bearer ' + key, null]) {
        const { res, result } = response()
        await handler(req(bearer), res)
        expect(result.status).toBe(404)
        expect(result.headers['Set-Cookie']).toBeUndefined()
      }
      expect(guard.attempt).not.toHaveBeenCalled()
    } finally { vi.unstubAllEnvs() }
  })
})
