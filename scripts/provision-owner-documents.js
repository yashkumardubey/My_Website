// Run privately, with private PDF paths and server-only secrets in .env.local.
import { readFile } from 'node:fs/promises'
import dotenv from 'dotenv'
import { decodePdf, readOwnerConfig } from '../lib/owner-documents.js'
import { createOwnerBlobStore } from '../lib/owner-blob-store.js'

dotenv.config({ path: '.env.local', quiet: true })
dotenv.config({ quiet: true })
const [resumePath, portfolioPath] = process.argv.slice(2)
if (!resumePath || !portfolioPath) {
  console.error('Usage: node scripts/provision-owner-documents.js /private/resume.pdf /private/portfolio.pdf')
  process.exit(1)
}
try {
  const resume = (await readFile(resumePath)).toString('base64')
  const portfolio = (await readFile(portfolioPath)).toString('base64')
  decodePdf(resume)
  decodePdf(portfolio)
  const { secret } = readOwnerConfig()
  const store = createOwnerBlobStore(secret)
  // Replace both as one authenticated encrypted package.
  const verified = await store.provisionDocuments({ resume, portfolio })
  if (verified.resume !== resume || verified.portfolio !== portfolio) throw new Error('Verification failed')
  console.log('Both encrypted private PDFs were provisioned and verified.')
} catch {
  console.error('Provisioning failed. Check PDF paths and private Vercel Blob configuration.')
  process.exitCode = 1
}
