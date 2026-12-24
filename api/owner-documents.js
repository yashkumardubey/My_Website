import nodemailer from 'nodemailer'
import { createOwnerBlobStore } from '../lib/owner-blob-store.js'
import { readOwnerMailConfig } from '../lib/owner-mail-config.js'
import { createOwnerDocumentsHandler, readOwnerConfig } from '../lib/owner-documents.js'

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed.' })
  }

  try {
    const { emails, secret } = readOwnerConfig()
    const store = createOwnerBlobStore(secret)
    const config = readOwnerMailConfig()
    const transporter = nodemailer.createTransport(config.transport)
    const sendMail = async (options) => {
      const result = await transporter.sendMail({ ...options, from: config.from })
      if (!result.accepted?.some(address => address.toLowerCase() === options.to)) throw new Error('Email rejected')
    }
    return await createOwnerDocumentsHandler({ store, sendMail, emails, secret })(req, res)
  } catch {
    return res.status(503).json({ error: 'Private document delivery is not configured yet.' })
  }
}
