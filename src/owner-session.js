// Only non-secret request metadata is retained in this tab so a refresh does
// not strand a received OTP. The access key, session cookie and OTP itself are
// never written to JS-managed browser storage.
const SLOT = 'owner-document-request-v1'
const DOCUMENTS = new Set(['both', 'resume', 'portfolio'])

export function readOwnerRequest(storage, now = Date.now()) {
  try {
    storage ??= window.sessionStorage
    const pending = JSON.parse(storage.getItem(SLOT) || 'null')
    if (!pending || typeof pending.email !== 'string' || pending.email.length > 254 ||
        !DOCUMENTS.has(pending.document) || !/^[a-f0-9]{48}$/.test(pending.challenge?.id || '') ||
        !/^[A-F0-9]{6}$/.test(pending.challenge.reference || '') ||
        pending.challenge.reference !== pending.challenge.id.slice(-6).toUpperCase() ||
        !Number.isSafeInteger(pending.challenge.expiresAt) || pending.challenge.expiresAt <= now ||
        pending.challenge.expiresAt > now + 600_000) return null
    return {
      email: pending.email, document: pending.document,
      challenge: pending.challenge,
      retryAt: Number.isSafeInteger(pending.retryAt) && pending.retryAt <= now + 3_600_000 ? pending.retryAt : 0,
    }
  } catch { return null }
}
export function saveOwnerRequest(value, storage) {
  try {
    storage ??= window.sessionStorage
    if (value) storage.setItem(SLOT, JSON.stringify(value))
    else storage.removeItem(SLOT)
  } catch { /* Storage-disabled browsing still works without refresh recovery. */ }
}
