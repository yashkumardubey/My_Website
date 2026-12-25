// Read a key from stdin, not command-line arguments or a committed file.
// Output only the verifier, which must be stored as a private Vercel secret.
import { createHash, webcrypto } from 'node:crypto'
import { deriveOwnerBearer } from '../src/owner-access-key.js'

let input = ''
process.stdin.setEncoding('utf8')
for await (const chunk of process.stdin) {
  input += chunk
  if (input.length > 130) throw new Error('Access key is too long')
}
const bearer = await deriveOwnerBearer(input, webcrypto.subtle)
console.log(createHash('sha256').update(bearer, 'utf8').digest('hex'))
