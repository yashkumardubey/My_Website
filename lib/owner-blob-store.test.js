import { describe, it, expect } from 'vitest'
import { BlobPreconditionFailedError } from '@vercel/blob'
import { createOwnerBlobStore, sealDocuments, openDocuments } from './owner-blob-store.js'

const secret = Buffer.alloc(32, 7)
const identity = 'a'.repeat(64)
const challenge = 'b'.repeat(48)
const digest = 'c'.repeat(64)
const sample = { resume: 'test-resume-contents', portfolio: 'test-portfolio-contents' }

function sdkFixture() {
  const records = new Map()
  const reads = []
  const writes = []
  let version = 0
  const sdk = {
    async get(path, options) {
      reads.push({ path, options })
      const record = records.get(path)
      if (!record) return null
      const bytes = Buffer.from(record.body, 'utf8')
      return { statusCode: 200, stream: new Response(bytes).body, blob: { size: bytes.length, etag: record.etag } }
    },
    async head(path) {
      const record = records.get(path)
      if (!record) throw new Error('not found')
      return { size: Buffer.byteLength(record.body), etag: record.etag }
    },
    async put(path, body, options) {
      writes.push({ path, body, options })
      const current = records.get(path)
      if (options.ifMatch && current?.etag !== options.ifMatch) throw new BlobPreconditionFailedError()
      if (options.allowOverwrite === false && current) throw new Error('Blob exists')
      records.set(path, { etag: '"v' + (++version) + '"' , body })
    },
  }
  return { sdk, records, reads, writes }
}

describe('private Vercel Blob storage', () => {
  it('encrypts the package using authenticated encryption and rejects corruption or a wrong secret', () => {
    const sealed = sealDocuments(sample, secret)
    expect(JSON.stringify(sealed)).not.toContain(sample.resume)
    expect(openDocuments(sealed, secret)).toEqual(sample)
    expect(() => openDocuments(sealed, Buffer.alloc(32, 8))).toThrow()
    const tampered = { ...sealed, tag: Buffer.alloc(16).toString('base64') }
    expect(() => openDocuments(tampered, secret)).toThrow()
  })
  it('stores and retrieves only encrypted packages through private, uncached Blob operations', async () => {
    const f = sdkFixture()
    const store = createOwnerBlobStore(secret, { BLOB_READ_WRITE_TOKEN: 'test-only' }, f.sdk)
    expect(await store.provisionDocuments(sample)).toEqual(sample)
    expect(await store.getDocuments()).toEqual(sample)
    expect(f.writes[0].body).not.toContain(sample.resume)
    expect(f.writes[0].options.access).toBe('private')
    expect(f.reads.every(r => r.options.access === 'private' && r.options.useCache === false)).toBe(true)
  })
  it('accepts chunked origin reads without Content-Length and still uses ETags for state', async () => {
    const f = sdkFixture()
    const originalGet = f.sdk.get
    f.sdk.get = async (...args) => {
      const result = await originalGet(...args)
      if (!result) return null
      return { ...result, headers: new Headers(), blob: { ...result.blob, size: 0 } }
    }
    const store = createOwnerBlobStore(secret, { BLOB_READ_WRITE_TOKEN: 'test-only' }, f.sdk)
    expect(await store.provisionDocuments(sample)).toEqual(sample)
    expect(await store.state.issue(identity, challenge, digest)).toBe(true)
    expect(await store.state.verify(identity, challenge, digest)).toBe(true)
    expect(await store.state.verify(identity, challenge, digest)).toBe(false)
    expect(f.writes.at(-1).options.ifMatch).toBeTruthy()
  })
  it('rejects oversized chunked state streams and declared size mismatches without writing', async () => {
    const f = sdkFixture()
    f.sdk.get = async () => ({ statusCode: 200, headers: new Headers(),
      blob: { size: 0, etag: 'v1' }, stream: new Response(Buffer.alloc(4097)).body })
    const store = createOwnerBlobStore(secret, { BLOB_READ_WRITE_TOKEN: 'test-only' }, f.sdk)
    await expect(store.state.issue(identity, challenge, digest)).rejects.toThrow('Invalid private Blob size')
    f.sdk.get = async () => ({ statusCode: 200, headers: new Headers({ 'content-length': '1' }),
      blob: { size: 1, etag: 'v1' }, stream: new Response(Buffer.from('{}')).body })
    await expect(store.state.issue(identity, challenge, digest)).rejects.toThrow('Invalid private Blob size')
    expect(f.writes).toHaveLength(0)
  })
  it('creates state without overwrite and uses matching ETags for every subsequent mutation', async () => {
    const f = sdkFixture()
    const a = createOwnerBlobStore(secret, { BLOB_READ_WRITE_TOKEN: 'test-only' }, f.sdk)
    const b = createOwnerBlobStore(secret, { BLOB_READ_WRITE_TOKEN: 'test-only' }, f.sdk)
    expect((await Promise.all([a.state.issue(identity, challenge, digest), b.state.issue(identity, challenge, digest)])).sort()).toEqual([false, true])
    expect((await Promise.all([a.state.verify(identity, challenge, digest), b.state.verify(identity, challenge, digest)])).sort()).toEqual([false, true])
    expect(f.writes[0].options.allowOverwrite).toBe(false)
    expect(f.writes.slice(2).every(w => w.options.allowOverwrite === true && typeof w.options.ifMatch === 'string')).toBe(true)
    expect(f.records.size).toBe(1)
  })
  it('atomically counts concurrent security attempts and globally limits alerts with weak origin ETags', async () => {
    const f = sdkFixture()
    const originalGet = f.sdk.get
    f.sdk.get = async (...args) => {
      const result = await originalGet(...args)
      return result && { ...result, blob: { ...result.blob, etag: 'W/' + result.blob.etag } }
    }
    const a = createOwnerBlobStore(secret, { BLOB_READ_WRITE_TOKEN: 'test-only' }, f.sdk)
    const b = createOwnerBlobStore(secret, { BLOB_READ_WRITE_TOKEN: 'test-only' }, f.sdk)
    const results = await Promise.all([a.security.attempt('invalid', identity), b.security.attempt('invalid', identity),
      a.security.attempt('invalid', identity), b.security.attempt('invalid', identity), a.security.attempt('invalid', identity)])
    expect(results.filter(r => r.alert)).toHaveLength(1)
    expect((await b.security.attempt('invalid', identity)).blocked).toBe(true)
    expect((await Promise.all([a.security.claimAlert(), b.security.claimAlert()])).sort()).toEqual([false, true])
    // The same verified strong ETag path also applies to one-time OTP consumption.
    expect(await a.state.issue(identity, challenge, digest)).toBe(true)
    expect((await Promise.all([a.state.verify(identity, challenge, digest), b.state.verify(identity, challenge, digest)])).sort()).toEqual([false, true])
    expect(f.writes.filter(w => w.options.ifMatch).every(w => !w.options.ifMatch.startsWith('W/'))).toBe(true)
  })
  it('fails closed when credentials are absent or state is corrupted', async () => {
    expect(() => createOwnerBlobStore(secret, {})).toThrow()
    const f = sdkFixture()
    const store = createOwnerBlobStore(secret, { BLOB_READ_WRITE_TOKEN: 'test-only' }, f.sdk)
    await store.state.issue(identity, challenge, digest)
    for (const record of f.records.values()) record.body = '{"version":1,"issuedAt":"invalid"}'
    await expect(store.state.verify(identity, challenge, digest)).rejects.toThrow()
  })
})
