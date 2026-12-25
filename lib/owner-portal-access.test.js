import { createHash } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { hasOwnerPortalAccess } from './owner-portal-access.js'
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
