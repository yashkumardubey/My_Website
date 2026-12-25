import nodemailer from 'nodemailer'
import { createOwnerBlobStore } from '../lib/owner-blob-store.js'
import { readOwnerMailConfig, classifyOwnerMailFailure } from '../lib/owner-mail-config.js'
import { createOwnerDocumentsHandler, readOwnerConfig } from '../lib/owner-documents.js'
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
