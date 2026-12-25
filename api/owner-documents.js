import nodemailer from 'nodemailer'
import { createOwnerBlobStore } from '../lib/owner-blob-store.js'
import { readOwnerMailConfig, classifyOwnerMailFailure } from '../lib/owner-mail-config.js'
import { createOwnerDocumentsHandler, readOwnerConfig } from '../lib/owner-documents.js'
import { authorizeResumeReplacement, resumeDigest } from '../lib/owner-resume-update.js'
import { hasOwnerPortalAccess, hasOwnerLinkKey, createOwnerSessionCookie, clearOwnerSessionCookie } from '../lib/owner-portal-access.js'

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (!hasOwnerPortalAccess(req)) return res.status(404).json({ error: 'Not found.' })
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed.' })
  }

  if (!req.headers?.['content-type']?.toLowerCase().startsWith('application/json')) {
    return res.status(415).json({ error: 'JSON required.' })
  }
  if (req.body?.action === 'open') {
    // A valid link establishes the session; cookie-only opens do not extend it.
    if (hasOwnerLinkKey(req)) res.setHeader('Set-Cookie', createOwnerSessionCookie())
    return res.status(200).json({ success: true })
  }
  if (req.body?.action === 'close') {
    res.setHeader('Set-Cookie', clearOwnerSessionCookie())
    return res.status(200).json({ success: true })
  }

  // Temporary scoped maintenance operation; requires the owner bearer AND
  // an expiring secret bound to the exact replacement PDF. Never emails or
  // discloses the existing documents.
  if (req.body?.action === 'replace-resume') {
    if (!authorizeResumeReplacement(req)) return res.status(404).json({ error: 'Not found.' })
    try {
      const { secret } = readOwnerConfig()
      const store = createOwnerBlobStore(secret)
      await store.replaceResume(req.body.resume)
      return res.status(200).json({ success: true, resumeSha256: resumeDigest(req.body.resume), portfolioUnchanged: true })
    } catch (error) {
      // This diagnostic is available only to the exact, expiring maintenance authorization.
      const allowed = new Set(['read-existing', 'decrypt-existing', 'validate-portfolio', 'seal', 'conditional-write', 'read-back', 'verify'])
      return res.status(503).json({ error: 'Private replacement failed.', stage: allowed.has(error?.stage) ? error.stage : 'configuration', reason: ['conflict', 'not-found', 'timeout', 'operation-failed'].includes(error?.reason) ? error.reason : 'unavailable' })
    }
  }

  try {
    const { emails, secret } = readOwnerConfig()
    const store = createOwnerBlobStore(secret)
    const config = readOwnerMailConfig()
    const transporter = nodemailer.createTransport(config.transport)
    const sendMail = async (options) => {
      try {
        const result = await transporter.sendMail({ ...options, from: config.from })
        if (!result.accepted?.some(address => address.toLowerCase() === options.to)) throw new Error('Email rejected')
      } catch (error) {
        console.warn('Owner document SMTP delivery failed', classifyOwnerMailFailure(error))
        throw error
      }
    }
    return await createOwnerDocumentsHandler({ store, sendMail, emails, secret })(req, res)
  } catch {
    return res.status(503).json({ error: 'Private document delivery is not configured yet.' })
  }
}
