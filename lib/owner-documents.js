import { createHmac, randomBytes, randomInt } from 'node:crypto'

import { OTP_EXPIRY_SECONDS } from './owner-otp-store.js'
export const DOCUMENTS = Object.freeze({
  resume: { key: 'resume', filename: 'Yash_Kumar_Dubey_Resume.pdf', title: 'Resume' },
  portfolio: { key: 'portfolio', filename: 'Project_Portfolio.pdf', title: 'Project portfolio' },
})
const MAX_PDF_BYTES = 5 * 1024 * 1024

function normalizedEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

export function readOwnerConfig(env = process.env) {
  const addresses = (env.OWNER_DOWNLOAD_EMAILS || '').split(',').map(normalizedEmail)
    .filter(Boolean)
  const emails = new Set(addresses)
  const secret = env.OWNER_DOWNLOAD_SECRET || ''
  // Do not enable this feature with incomplete configuration or a broad allowlist.
  if (emails.size !== 2 || addresses.length !== 2 ||
      addresses.some(email => !/^[a-z0-9._%+-]+@gmail\.com$/.test(email)) ||
      !/^[a-f0-9]{64}$/i.test(secret)) {
    throw new Error('Owner download configuration missing')
  }
  return { emails, secret: Buffer.from(secret, 'hex') }
}

export function decodePdf(value) {
  if (typeof value !== 'string' || value.length > Math.ceil(MAX_PDF_BYTES / 3) * 4 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) throw new Error('Private PDF not provisioned')
  const pdf = Buffer.from(value, 'base64')
  if (pdf.length > MAX_PDF_BYTES || pdf.length < 5 || pdf.subarray(0, 5).toString() !== '%PDF-' ||
      pdf.toString('base64') !== value) throw new Error('Invalid PDF')
  return pdf
}

function hmac(secret, ...parts) {
  return createHmac('sha256', secret).update(JSON.stringify(parts)).digest('hex')
}

function selectedDocuments(selection) {
  if (selection === 'both') return Object.values(DOCUMENTS)
  return Object.hasOwn(DOCUMENTS, selection) ? [DOCUMENTS[selection]] : null
}

export function createOwnerDocumentsHandler({ store, sendMail, emails, secret, audit = () => {} }) {
  return async function ownerDocuments(req, res) {
    res.setHeader('Cache-Control', 'no-store')
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST')
      return res.status(405).json({ error: 'Method not allowed.' })
    }
    if (!req.headers?.['content-type']?.toLowerCase().startsWith('application/json')) {
      return res.status(415).json({ error: 'JSON required.' })
    }
    const body = req.body
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({ error: 'Invalid request.' })
    }
    const email = normalizedEmail(body.email)
    const selection = typeof body.document === 'string' ? body.document : ''
    const documents = selectedDocuments(selection)
    if (!documents || !['request', 'verify'].includes(body.action)) {
      return res.status(400).json({ error: 'Invalid request.' })
    }
    if (!emails.has(email)) {
      audit('recipient-rejected')
      return res.status(403).json({ error: 'This feature is restricted to authorized owner accounts.' })
    }

    const identity = hmac(secret, 'owner', email)
    try {
      if (body.action === 'request') {
        if (!await store.hasDocuments()) {
          return res.status(503).json({ error: 'Private document delivery is not ready. Please try later.' })
        }
        const challengeId = randomBytes(24).toString('hex')
        const code = randomInt(0, 100000000).toString().padStart(8, '0')
        const digest = hmac(secret, 'otp', email, selection, challengeId, code)
        const { issued, retryAfter } = await store.state.issueWithRetry(identity, challengeId, digest)
        if (!issued) {
          res.setHeader('Retry-After', String(retryAfter))
          return res.status(429).json({ error: 'Please wait before requesting another code.', retryAfter })
        }
        const reference = challengeId.slice(-6).toUpperCase()
        try {
          await sendMail({
            to: email,
            subject: `Your private document verification code — ${reference}`,
            text: `Your one-time code is ${code}.\n\nRequest reference: ${reference}\nThis code is valid for 10 minutes and only for this request. Use the latest email with the matching reference shown on the website.\n\nIf you did not request it, ignore this message.`,
          })
        } catch {
          await store.state.revoke(identity, challengeId)
          res.setHeader('Retry-After', String(retryAfter))
          return res.status(503).json({ error: 'Unable to send verification email. Please request a new code after the waiting period.', retryAfter, challengeInvalidated: true })
        }
        audit('otp-issued')
        return res.status(200).json({ success: true, challengeId, reference, expiresIn: OTP_EXPIRY_SECONDS, resendAfter: retryAfter })
      }

      if (typeof body.challengeId !== 'string' || !/^[a-f0-9]{48}$/.test(body.challengeId) ||
          typeof body.code !== 'string' || !/^\d{8}$/.test(body.code)) {
        return res.status(400).json({ error: 'Enter the eight-digit verification code.' })
      }
      const digest = hmac(secret, 'otp', email, selection, body.challengeId, body.code)
      const verified = await store.state.verify(identity, body.challengeId, digest)
      if (!verified) {
        audit('otp-rejected')
        return res.status(401).json({ error: 'Incorrect, expired or already-used code. Request a new code if necessary.' })
      }

      // OTP is consumed before fetching/sending. Never allow a replay or a client-supplied attachment/recipient.
      const packageData = await store.getDocuments()
      const attachments = []
      for (const doc of documents) {
        attachments.push({ filename: doc.filename, contentType: 'application/pdf', content: decodePdf(packageData[doc.key]) })
      }
      await sendMail({
        to: email,
        subject: 'Your verified private document download',
        text: 'Your requested document(s) are attached. This message was sent after verification of your authorized email address.',
        attachments,
      })
      audit('verified-documents-sent')
      return res.status(200).json({ success: true, message: 'Your requested PDF(s) have been sent to your verified email address.' })
    } catch {
      // Never log verification codes, email addresses, document contents or provider credentials.
      return res.status(503).json({ error: 'Private document delivery is temporarily unavailable. Please request a new code and try later.' })
    }
  }
}
