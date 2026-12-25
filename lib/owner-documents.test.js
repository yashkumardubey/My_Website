import { describe, expect, it } from 'vitest'
import { createOwnerDocumentsHandler, DOCUMENTS, readOwnerConfig, decodePdf } from './owner-documents.js'
import { createOwnerOtpStore } from './owner-otp-store.js'

const OWNER = 'owner-one@gmail.com'
const OTHER_OWNER = 'owner-two@gmail.com'
const SAMPLE = Buffer.from('%PDF-1.7\nprivate test file\n').toString('base64')

function fixture({ onMail = async () => {} } = {}) {
  const state = new Map()
  const mail = []
  const documents = new Map(Object.values(DOCUMENTS).map(doc => [doc.key, SAMPLE]))
  let now = 1_800_000_000_000
  const otp = createOwnerOtpStore({
    clock: () => now,
    async read(identity) {
      return state.has(identity) ? structuredClone(state.get(identity)) : null
    },
    async compareAndSwap(identity, etag, value) {
      const current = state.get(identity)
      if ((current?.etag ?? null) !== etag) return false
      state.set(identity, { etag: String(Number(current?.etag || 0) + 1), value: structuredClone(value) })
      return true
    },
  })
  const store = {
    state: otp,
    async hasDocuments() { return documents.has('resume') && documents.has('portfolio') },
    async getDocuments() { return Object.fromEntries(documents) },
  }
  const handler = createOwnerDocumentsHandler({
    store, sendMail: async options => { mail.push(options); await onMail(options, state) },
    emails: new Set([OWNER, OTHER_OWNER]), secret: Buffer.alloc(32, 42),
  })
  async function call(body, method = 'POST') {
    const result = { headers: {} }
    const res = {
      setHeader(name, value) { result.headers[name] = value },
      status(status) { result.status = status; return this },
      json(data) { result.data = data; return this },
    }
    await handler({ method, headers: { 'content-type': 'application/json' }, body }, res)
    return result
  }
  return { call, mail, state, documents, advance: ms => { now += ms } }
}
async function request(fixture, document = 'both', email = OWNER) {
  const result = await fixture.call({ action: 'request', document, email })
  const code = fixture.mail.at(-1)?.text.match(/\b\d{8}\b/)?.[0]
  return { challengeId: result.data.challengeId, code, document, email }
}

describe('private document delivery', () => {
  it('allows only configured addresses and rejects direct GET', async () => {
    const f = fixture()
    expect((await f.call({ action: 'request', email: 'stranger@example.com', document: 'both' })).status).toBe(403)
    expect((await f.call({}, 'GET')).status).toBe(405)
    expect(f.mail).toHaveLength(0)
  })
  it('sends a code and then both PDFs only to the verified account; replay fails', async () => {
    const f = fixture()
    const challenge = await request(f)
    expect(f.mail[0].to).toBe(OWNER)
    expect(f.mail[0].attachments).toBeUndefined()
    const verified = await f.call({ action: 'verify', ...challenge })
    expect(verified.status).toBe(200)
    expect(verified.headers['Cache-Control']).toBe('no-store')
    expect(f.mail[1].to).toBe(OWNER)
    expect(f.mail[1].attachments.map(a => a.filename)).toEqual(['Yash_Kumar_Dubey_Resume.pdf', 'Project_Portfolio.pdf'])
    expect((await f.call({ action: 'verify', ...challenge })).status).toBe(401)
    expect(f.mail).toHaveLength(2)
  })
  it('binds OTP to recipient and selected document', async () => {
    const f = fixture()
    const challenge = await request(f, 'resume')
    expect((await f.call({ action: 'verify', ...challenge, email: OTHER_OWNER })).status).toBe(401)
    expect((await f.call({ action: 'verify', ...challenge, document: 'portfolio' })).status).toBe(401)
    expect((await f.call({ action: 'verify', ...challenge })).status).toBe(200)
    expect(f.mail[1].attachments).toHaveLength(1)
  })
  it('rejects a second OTP request during cooldown and exhausts invalid attempts', async () => {
    const f = fixture()
    const challenge = await request(f, 'portfolio', OTHER_OWNER)
    expect((await f.call({ action: 'request', email: OTHER_OWNER, document: 'both' })).status).toBe(429)
    const incorrect = challenge.code === '00000000' ? '00000001' : '00000000'
    for (let n = 0; n < 5; n++) expect((await f.call({ action: 'verify', ...challenge, code: incorrect })).status).toBe(401)
    expect((await f.call({ action: 'verify', ...challenge })).status).toBe(401)
    expect(f.mail).toHaveLength(1)
  })
  it('provides the exact resend delay, sends a fresh reference, and preserves the current challenge on a throttled request', async () => {
    const f = fixture()
    const body = { action: 'request', email: OWNER, document: 'both' }
    const first = await f.call(body)
    expect(first.status).toBe(200)
    expect(first.data.resendAfter).toBe(60)
    expect(first.data.reference).toBe(first.data.challengeId.slice(-6).toUpperCase())
    expect(f.mail[0].subject).toContain(first.data.reference)
    const firstCode = f.mail[0].text.match(/\b\d{8}\b/)[0]
    f.advance(25_000)
    const throttled = await f.call(body)
    expect(throttled.status).toBe(429)
    expect(throttled.data.retryAfter).toBe(35)
    expect(Number(throttled.headers['Retry-After'])).toBe(35)
    expect(f.mail).toHaveLength(1)
    f.advance(35_001)
    const second = await f.call(body)
    expect(second.status).toBe(200)
    expect(second.data.challengeId).not.toBe(first.data.challengeId)
    expect(f.mail[1].subject).toContain(second.data.reference)
    expect((await f.call({ ...body, action: 'verify', code: firstCode, challengeId: first.data.challengeId })).status).toBe(401)
    const newCode = f.mail[1].text.match(/\b\d{8}\b/)[0]
    expect((await f.call({ ...body, action: 'verify', code: newCode, challengeId: second.data.challengeId })).status).toBe(200)
  })
  it('reports the hourly limit on the third successful issuance before the user tries to resend', async () => {
    const f = fixture()
    const body = { action: 'request', email: OWNER, document: 'both' }
    expect((await f.call(body)).data.resendAfter).toBe(60)
    f.advance(60_000)
    expect((await f.call(body)).data.resendAfter).toBe(60)
    f.advance(60_000)
    const third = await f.call(body)
    expect(third.status).toBe(200)
    expect(third.data.resendAfter).toBe(3480)
    expect((await f.call(body)).data.retryAfter).toBe(3480)
    expect(f.mail).toHaveLength(3)
  })
  it('rejects missing and expired challenges and refuses to email missing PDFs', async () => {
    const f = fixture()
    const challenge = await request(f)
    f.advance(600_001)
    expect((await f.call({ action: 'verify', ...challenge })).status).toBe(401)
    const g = fixture()
    g.documents.clear()
    expect((await g.call({ action: 'request', email: OWNER, document: 'both' })).status).toBe(503)
    expect(g.mail).toHaveLength(0)
  })
  it('enforces one shared issuance and one consumption across concurrent invocations', async () => {
    const f = fixture()
    const body = { action: 'request', document: 'both', email: OWNER }
    const responses = await Promise.all([f.call(body), f.call(body), f.call(body)])
    expect(responses.map(r => r.status).sort()).toEqual([200, 429, 429])
    expect(f.mail).toHaveLength(1)
    const challengeId = responses.find(r => r.status === 200).data.challengeId
    const code = f.mail[0].text.match(/\b\d{8}\b/)[0]
    const verification = { ...body, action: 'verify', challengeId, code }
    const results = await Promise.all([f.call(verification), f.call(verification)])
    expect(results.map(r => r.status).sort()).toEqual([200, 401])
    expect(f.mail).toHaveLength(2)
  })
  it('limits requests across the full hour and invalidates a replaced code', async () => {
    const f = fixture()
    const first = await request(f)
    f.advance(120_001)
    await request(f)
    expect((await f.call({ action: 'verify', ...first })).status).toBe(401)
    f.advance(120_001)
    await request(f)
    f.advance(120_001)
    expect((await f.call({ action: 'request', email: OWNER, document: 'both' })).status).toBe(429)
    f.advance(3_600_001)
    expect((await f.call({ action: 'request', email: OWNER, document: 'both' })).status).toBe(200)
  })
  it('revokes an issued OTP when SMTP fails and never releases either PDF', async () => {
    let failedChallenge
    const f = fixture({ onMail: async (message, state) => {
      failedChallenge = {
        challengeId: [...state.values()][0].value.challenge.id,
        code: message.text.match(/\b\d{8}\b/)[0],
      }
      throw Object.assign(new Error('test SMTP rejection'), { code: 'EAUTH', responseCode: 554 })
    } })
    const input = { email: OWNER, document: 'both' }
    const failed = await f.call({ ...input, action: 'request' })
    expect(failed.status).toBe(503)
    expect(failed.data).not.toHaveProperty('challengeId')
    expect([...f.state.values()][0].value.challenge).toBeNull()
    expect((await f.call({ ...input, ...failedChallenge, action: 'verify' })).status).toBe(401)
    expect(f.mail).toHaveLength(1)
    expect(f.mail[0].attachments).toBeUndefined()
  })
  it('consumes a verified OTP even if SMTP fails while sending attachments', async () => {
    const f = fixture({ onMail: async message => {
      if (message.attachments) throw new Error('test SMTP delivery failure')
    } })
    const challenge = await request(f)
    expect((await f.call({ action: 'verify', ...challenge })).status).toBe(503)
    expect((await f.call({ action: 'verify', ...challenge })).status).toBe(401)
    expect(f.mail).toHaveLength(2)
    expect(f.mail[1].to).toBe(OWNER)
    expect(f.mail[1].attachments.map(a => a.filename)).toEqual(['Yash_Kumar_Dubey_Resume.pdf', 'Project_Portfolio.pdf'])
  })
  it('fails closed on malformed configuration and invalid files', () => {
    expect(() => readOwnerConfig({})).toThrow()
    expect(() => readOwnerConfig({ OWNER_DOWNLOAD_EMAILS: OWNER, OWNER_DOWNLOAD_SECRET: 'a'.repeat(64) })).toThrow()
    expect(() => decodePdf(Buffer.from('not a PDF').toString('base64'))).toThrow()
    expect(decodePdf(SAMPLE).toString()).toMatch(/^%PDF-/)
  })
})
