// This module must never be imported by the browser bundle.
import { get, put, head, BlobPreconditionFailedError, BlobNotFoundError } from '@vercel/blob'
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto'
import { types } from 'node:util'
import { createOwnerOtpStore } from './owner-otp-store.js'
import { createOwnerSecurity } from './owner-security.js'

const PREFIX = 'owner-documents/v2/'
const DOCUMENT_PATH = PREFIX + 'sealed-documents.json'
const AAD = Buffer.from('portfolio:owner-documents:v2')
const MAX_PACKAGE_BYTES = 20 * 1024 * 1024
const MAX_STATE_BYTES = 4096
const MAX_SECURITY_BYTES = 8192

function encryptionKey(secret) {
  return Buffer.from(hkdfSync('sha256', secret, Buffer.from('owner-document-storage-v2'), AAD, 32))
}

export function sealDocuments(documents, secret) {
  const nonce = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(secret), nonce)
  cipher.setAAD(AAD)
  const body = Buffer.concat([cipher.update(JSON.stringify(documents), 'utf8'), cipher.final()])
  return { version: 2, nonce: nonce.toString('base64'), tag: cipher.getAuthTag().toString('base64'), ciphertext: body.toString('base64') }
}

export function openDocuments(envelope, secret) {
  if (!envelope || envelope.version !== 2 || typeof envelope.ciphertext !== 'string' ||
      envelope.ciphertext.length > MAX_PACKAGE_BYTES || typeof envelope.nonce !== 'string' ||
      typeof envelope.tag !== 'string') throw new Error('Invalid private document envelope')
  const nonce = Buffer.from(envelope.nonce, 'base64')
  const tag = Buffer.from(envelope.tag, 'base64')
  if (nonce.length !== 12 || tag.length !== 16) throw new Error('Invalid private document authentication data')
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(secret), nonce)
  decipher.setAAD(AAD)
  decipher.setAuthTag(tag)
  const clear = Buffer.concat([decipher.update(Buffer.from(envelope.ciphertext, 'base64')), decipher.final()])
  return JSON.parse(clear.toString('utf8'))
}

export function createOwnerBlobStore(secret, env = process.env, sdk = { get, put, head }) {
  const token = env.BLOB_READ_WRITE_TOKEN
  if (!token || !secret || secret.length !== 32) throw new Error('Private Blob storage not configured')
  const path = identity => {
    if (!/^[0-9a-f]{64}$/.test(identity)) throw new Error('Invalid private identity')
    return PREFIX + 'otp/' + identity + '.json'
  }
  const readOptions = () => ({ token, access: 'private', useCache: false, abortSignal: AbortSignal.timeout(8000) })
  const writeOptions = () => ({ token, access: 'private', contentType: 'application/json', addRandomSuffix: false,
    cacheControlMaxAge: 60, abortSignal: AbortSignal.timeout(8000) })

  async function readJson(pathname, maxBytes) {
    const result = await sdk.get(pathname, readOptions())
    if (result === null) return null
    if (result.statusCode !== 200 || !result.stream || typeof result.blob.etag !== 'string' || !result.blob.etag ||
        !Number.isSafeInteger(result.blob.size) || result.blob.size < 0 || result.blob.size > maxBytes) throw new Error('Invalid private Blob response')
    // The SDK reports size 0 when an origin response omits Content-Length.
    // Treat that as unknown, never as permission to buffer an unbounded stream.
    const unknownSize = result.blob.size === 0 && result.headers?.get('content-length') == null
    const reader = result.stream.getReader()
    const chunks = []
    let length = 0
    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        if (!types.isUint8Array(value) || value.byteLength > maxBytes - length) {
          await reader.cancel()
          throw new Error('Invalid private Blob size')
        }
        length += value.byteLength
        if (!unknownSize && length > result.blob.size) {
          await reader.cancel()
          throw new Error('Invalid private Blob size')
        }
        chunks.push(Buffer.from(value))
      }
    } finally {
      reader.releaseLock()
    }
    if (!length || (!unknownSize && length !== result.blob.size)) throw new Error('Invalid private Blob size')
    const bytes = Buffer.concat(chunks, length)
    return { value: JSON.parse(bytes.toString('utf8')), etag: result.blob.etag }
  }

  // The private origin GET sometimes returns a weak ETag (W/"...").
  // Blob's conditional write expects the strong metadata ETag. Validate the
  // exact underlying version before CAS; never fall back to blind overwrite.
  async function compareAndSwap(pathname, previousEtag, next, maxBytes) {
    const body = JSON.stringify(next)
    if (Buffer.byteLength(body) > maxBytes) throw new Error('Private state exceeds bound')
    let etag = previousEtag
    try {
      if (typeof etag === 'string' && etag.startsWith('W/')) {
        const metadata = await sdk.head(pathname, { token, abortSignal: AbortSignal.timeout(8000) })
        if (metadata.etag !== etag.slice(2)) return false
        etag = metadata.etag
      }
      await sdk.put(pathname, body, {
        ...writeOptions(),
        ...(etag === null ? { allowOverwrite: false } : { allowOverwrite: true, ifMatch: etag }),
      })
      return true
    } catch (error) {
      if (error instanceof BlobPreconditionFailedError || error instanceof BlobNotFoundError) return false
      // A concurrent creator may have won; otherwise fail closed.
      if (etag === null && await readJson(pathname, maxBytes)) return false
      throw error
    }
  }
  const state = createOwnerOtpStore({
    read: identity => readJson(path(identity), MAX_STATE_BYTES),
    compareAndSwap: (identity, etag, next) => compareAndSwap(path(identity), etag, next, MAX_STATE_BYTES),
  })
  const security = createOwnerSecurity({
    async mutate(slot, update) {
      if (!/^(?:alert|(?:invalid|authorized)\/[0-9a-f]{2})$/.test(slot)) throw new Error('Invalid security state path')
      const pathname = PREFIX + 'security/v1/' + slot + '.json'
      for (let i = 0; i < 8; i++) {
        const record = await readJson(pathname, MAX_SECURITY_BYTES)
        const { next, result } = update(record?.value ?? null)
        if (next === null || await compareAndSwap(pathname, record?.etag ?? null, next, MAX_SECURITY_BYTES)) return result
      }
      throw new Error('Concurrent private security update')
    },
  })
  return {
    state,
    security,
    async hasDocuments() {
      try {
        const result = await sdk.head(DOCUMENT_PATH, { token, abortSignal: AbortSignal.timeout(8000) })
        return result.size > 0 && result.size <= MAX_PACKAGE_BYTES
      } catch (error) {
        if (error instanceof BlobNotFoundError) return false
        throw error
      }
    },
    async getDocuments() {
      const record = await readJson(DOCUMENT_PATH, MAX_PACKAGE_BYTES)
      if (!record) throw new Error('Private PDFs not provisioned')
      return openDocuments(record.value, secret)
    },
    async provisionDocuments(documents) {
      const sealed = JSON.stringify(sealDocuments(documents, secret))
      if (Buffer.byteLength(sealed) > MAX_PACKAGE_BYTES) throw new Error('Private PDFs exceed package size')
      await sdk.put(DOCUMENT_PATH, sealed, { ...writeOptions(), allowOverwrite: true })
      const verified = await readJson(DOCUMENT_PATH, MAX_PACKAGE_BYTES)
      if (!verified) throw new Error('Private PDF verification failed')
      return openDocuments(verified.value, secret)
    },
  }
}
