import nodemailer from 'nodemailer'
import { createOwnerBlobStore } from '../lib/owner-blob-store.js'
import { readOwnerMailConfig, classifyOwnerMailFailure } from '../lib/owner-mail-config.js'
import { createOwnerDocumentsHandler, readOwnerConfig } from '../lib/owner-documents.js'
import { hasOwnerPortalAccess, hasOwnerLinkKey, createOwnerSessionCookie, clearOwnerSessionCookie } from '../lib/owner-portal-access.js'
import { ownerPortalDisabled, sourceFingerprint } from '../lib/owner-security.js'

const notFound = res => res.status(404).json({ error: 'Not found.' })
const temporarilyUnavailable = res => res.status(503).json({ error: 'Private document delivery is temporarily unavailable.' })

// Advisory warm-instance cache for already persisted invalid-key blocks.
// Bounded memory and expiry; never cache authorization or a successful rate
// check. A cold invocation still resolves the durable Blob state.
const invalidBlocks = new Map()
function cachedBlock(source) {
  const until = invalidBlocks.get(source)
  if (until === undefined) return 0
  const remaining = Math.ceil((until - Date.now()) / 1000)
  if (remaining <= 0) { invalidBlocks.delete(source); return 0 }
  return remaining
}
function rememberBlock(source, retryAfter) {
  if (invalidBlocks.size >= 512 && !invalidBlocks.has(source)) invalidBlocks.delete(invalidBlocks.keys().next().value)
  invalidBlocks.set(source, Date.now() + retryAfter * 1000)
}

// Only internal constant event names and a keyed, truncated identifier are
// logged. Never record raw client IPs, credentials, email addresses or bodies.
function audit(event, source) {
  console.info('Owner security', { event, ...(source ? { source: source.slice(0, 12) } : {}) })
}
function makeMailer() {
  const config = readOwnerMailConfig()
  const transporter = nodemailer.createTransport(config.transport)
  return async options => {
    try {
      const result = await transporter.sendMail({ ...options, from: config.from })
      if (!result.accepted?.some(address => address.toLowerCase() === options.to)) throw new Error('Email rejected')
    } catch (error) {
      console.warn('Owner document SMTP delivery failed', classifyOwnerMailFailure(error))
      throw error
    }
  }
}

// Persist the global alert reservation BEFORE SMTP, so even parallel requests
// or failed deliveries cannot turn the owner mailbox into an email flood.
async function notifyIfNeeded(store, emails, event, source) {
  try {
    if (!await store.security.claimAlert()) return
    await makeMailer()({
      to: [...emails][0],
      subject: 'Private document portal security alert',
      text: 'The private document portal detected repeated access attempts and activated temporary throttling. ' +
        'If this was not you, review the Vercel security logs and consider rotating your owner access key. ' +
        'No action is needed on any link in this email; use your normal site and Vercel dashboard.',
    })
    audit(event + '-alert-sent', source)
  } catch {
    audit('alert-unavailable', source)
  }
}
function throttled(res, retryAfter) {
  res.setHeader('Retry-After', String(retryAfter))
  return res.status(429).json({ error: 'Please wait before trying again.', retryAfter })
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (ownerPortalDisabled()) return notFound(res)
  const authorized = hasOwnerPortalAccess(req)
  if (!authorized) {
    // Ordinary anonymous probes and expired cookie-only sessions remain a
    // cheap 404. Explicit failed key attempts receive bounded abuse tracking.
    if (req.method !== 'POST' || typeof req.headers?.authorization !== 'string' ||
        !/^Bearer [a-f0-9]{64}$/.test(req.headers.authorization)) return notFound(res)
    try {
      const { emails, secret } = readOwnerConfig()
      const store = createOwnerBlobStore(secret)
      const source = sourceFingerprint(req, secret)
      // The SDK store is constructed without network access. Use the cache
      // only in production; tests exercise each durable decision directly.
      if (process.env.VERCEL === '1') {
        const remaining = cachedBlock(source)
        if (remaining) return throttled(res, remaining)
      }
      const guard = await store.security.attempt('invalid', source)
      if (guard.blocked && process.env.VERCEL === '1') rememberBlock(source, guard.retryAfter)
      if (guard.alert) {
        audit('key-attempts-blocked', source)
        await notifyIfNeeded(store, emails, 'key-attempts-blocked', source)
      } else if (!guard.blocked) {
        audit('key-rejected', source)
      }
      // Separate invalid and valid lanes: an unknown caller cannot lock out
      // a legitimate owner merely by guessing from a shared IP address.
      if (guard.blocked) return throttled(res, guard.retryAfter)
    } catch {
      audit('invalid-attempt-tracking-unavailable')
      // Authentication remains fail closed even when security storage fails.
    }
    return notFound(res)
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed.' })
  }
  if (!req.headers?.['content-type']?.toLowerCase().startsWith('application/json')) {
    return res.status(415).json({ error: 'JSON required.' })
  }
  if (req.body?.action === 'close') {
    res.setHeader('Set-Cookie', clearOwnerSessionCookie())
    return res.status(200).json({ success: true })
  }

  try {
    const { emails, secret } = readOwnerConfig()
    const store = createOwnerBlobStore(secret)
    const source = sourceFingerprint(req, secret)
    const guard = await store.security.attempt('authorized', source)
    if (guard.alert) {
      audit('authorized-rate-limit', source)
      await notifyIfNeeded(store, emails, 'authorized-rate-limit', source)
    }
    if (!guard.allowed) return throttled(res, guard.retryAfter)

    if (req.body?.action === 'open') {
      // A valid link establishes the session; cookie-only opens do not extend it.
      if (hasOwnerLinkKey(req)) {
        res.setHeader('Set-Cookie', createOwnerSessionCookie())
        audit('owner-session-opened', source)
      }
      return res.status(200).json({ success: true })
    }
    return await createOwnerDocumentsHandler({
      store, sendMail: makeMailer(), emails, secret,
      audit: event => audit(event, source),
    })(req, res)
  } catch {
    audit('owner-operation-unavailable')
    return temporarilyUnavailable(res)
  }
}
