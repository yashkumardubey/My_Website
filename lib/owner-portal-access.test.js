import { createHash, webcrypto } from 'node:crypto'
import { deriveOwnerBearer } from '../src/owner-access-key.js'
import { describe, expect, it, vi } from 'vitest'
import { hasOwnerPortalAccess, createOwnerSessionCookie, OWNER_SESSION_SECONDS, OWNER_SESSION_COOKIE } from './owner-portal-access.js'
import handler from '../api/owner-documents.js'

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
    vi.stubEnv('OWNER_PORTAL_KEY_HASH', env.OWNER_PORTAL_KEY_HASH)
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
  it('returns generic 404 before mail configuration, OTP issuance or document retrieval', async () => {
    vi.stubEnv('OWNER_PORTAL_KEY_HASH', env.OWNER_PORTAL_KEY_HASH)
    try {
      for (const body of [{ action: 'open' }, { action: 'request', email: 'owner@gmail.com', document: 'both' }, { action: 'verify' }]) {
        const { res, result } = response()
        await handler(req(null, body), res)
        expect(result).toMatchObject({ status: 404, data: { error: 'Not found.' }, headers: { 'Cache-Control': 'no-store' } })
      }
      const { res, result } = response()
      await handler(req('Bearer ' + key), res)
      expect(result).toMatchObject({ status: 200, data: { success: true }, headers: { 'Cache-Control': 'no-store' } })
    } finally { vi.unstubAllEnvs() }
  })
})
