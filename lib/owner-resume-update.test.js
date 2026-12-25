import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { authorizeResumeReplacement, resumeDigest } from './owner-resume-update.js'
const digest = value => createHash('sha256').update(value).digest('hex')
const key = 'a'.repeat(64)
const token = 'b'.repeat(64)
const now = 1800000000000
const expiry = now + 600000
const resume = Buffer.from('%PDF-1.4\\nsynthetic test').toString('base64')
const env = { OWNER_PORTAL_KEY_HASH: digest(key), OWNER_RESUME_UPDATE_AUTH: expiry + ':' + digest(expiry + ':' + token + ':' + resumeDigest(resume)) }
const req = (headers = {}, pdf = resume) => ({ headers: { authorization: 'Bearer ' + key, 'x-owner-resume-update-token': token, ...headers }, body: { resume: pdf } })
describe('scoped temporary resume replacement', () => {
  it('requires the exact owner bearer, expiring token and exact PDF', () => {
    expect(authorizeResumeReplacement(req(), env, now)).toBe(true)
    expect(authorizeResumeReplacement(req({ authorization: undefined }), env, now)).toBe(false)
    expect(authorizeResumeReplacement(req({ 'x-owner-resume-update-token': 'c'.repeat(64) }), env, now)).toBe(false)
    expect(authorizeResumeReplacement(req({}, Buffer.from('%PDF-1.4 other').toString('base64')), env, now)).toBe(false)
    expect(authorizeResumeReplacement(req({}, 'invalid'), env, now)).toBe(false)
    expect(authorizeResumeReplacement(req(), env, expiry)).toBe(false)
    expect(authorizeResumeReplacement(req(), { OWNER_PORTAL_KEY_HASH: digest(key) }, now)).toBe(false)
  })
})
