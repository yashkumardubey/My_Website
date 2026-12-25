import React, { useEffect, useRef, useState } from 'react'
import { FiArrowLeft, FiCheckCircle, FiFileText, FiLock, FiMail, FiRefreshCw, FiShield, FiClock } from 'react-icons/fi'
import './OwnerDocuments.css'
import { readOwnerRequest, saveOwnerRequest } from '../owner-session'

const countdown = seconds => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
const secondsUntil = (until, now) => Math.max(0, Math.ceil((until - now) / 1000))

async function callOwner(accessKey, body) {
  const response = await fetch('/api/owner-documents', {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', ...(accessKey ? { Authorization: `Bearer ${accessKey}` } : {}) },
    credentials: 'same-origin',
    body: JSON.stringify(body),
  })
  return { response, result: await response.json() }
}

export default function OwnerDocuments({ accessKey, onClose }) {
  const [authorized, setAuthorized] = useState(false)
  const [openingError, setOpeningError] = useState(false)
  const [openAttempt, setOpenAttempt] = useState(0)
  const [email, setEmail] = useState('')
  const [document, setDocument] = useState('both')
  const [code, setCode] = useState('')
  const [challenge, setChallenge] = useState(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [now, setNow] = useState(Date.now)
  const [retryByEmail, setRetryByEmail] = useState({})
  const [delivered, setDelivered] = useState(false)
  const emailInput = useRef(null)
  const codeInput = useRef(null)
  const pending = useRef(false)

  // This view is never rendered until the server proves possession of the
  // private link. Invalid keys quietly return to the public home page.
  useEffect(() => {
    let active = true
    if (accessKey && !/^[a-f0-9]{64}$/.test(accessKey)) { onClose(); return }
    setOpeningError(false)
    callOwner(accessKey, { action: 'open' }).then(({ response, result }) => {
      if (!active) return
      if (response.ok && result.success) {
        const pendingRequest = readOwnerRequest()
        if (pendingRequest) {
          setEmail(pendingRequest.email)
          setDocument(pendingRequest.document)
          setChallenge(pendingRequest.challenge)
          setRetryByEmail({ [pendingRequest.email]: pendingRequest.retryAt })
          setMessage('Use the verification code from the email with the matching reference.')
        }
        setAuthorized(true)
      } else if (response.status === 404) {
        saveOwnerRequest(null)
        onClose()
      } else setOpeningError(true)
    }).catch(() => { if (active) setOpeningError(true) })
    return () => { active = false }
  }, [accessKey, onClose, openAttempt])

  useEffect(() => {
    if (!authorized) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [authorized])

  useEffect(() => {
    if (authorized && !delivered) (challenge ? codeInput.current : emailInput.current)?.focus()
  }, [authorized, challenge, delivered])

  const ownerEmail = email.trim().toLowerCase()
  const retrySeconds = secondsUntil(retryByEmail[ownerEmail] || 0, now)
  const expirySeconds = challenge ? secondsUntil(challenge.expiresAt, now) : 0

  useEffect(() => {
    if (!authorized) return
    saveOwnerRequest(challenge && !delivered ? {
      email: ownerEmail, document, challenge, retryAt: retryByEmail[ownerEmail] || 0,
    } : null)
  }, [authorized, ownerEmail, document, challenge, retryByEmail, delivered])

  async function closePortal() {
    saveOwnerRequest(null)
    setBusy(true)
    try { await callOwner(accessKey, { action: 'close' }) } catch { /* Session will expire automatically. */ }
    onClose()
  }

  function setWait(seconds) {
    if (!Number.isFinite(seconds) || seconds <= 0) return
    const time = Date.now()
    setNow(time)
    setRetryByEmail(prev => ({ ...prev, [ownerEmail]: time + seconds * 1000 }))
  }

  function changeDetails() {
    setCode('')
    setChallenge(null)
    setMessage('')
    setError('')
    setDelivered(false)
  }

  async function perform(action) {
    if (pending.current || (action === 'request' && retrySeconds > 0)) return
    pending.current = true
    setBusy(true)
    setMessage('')
    setError('')
    try {
      const { response, result } = await callOwner(accessKey, action === 'verify'
        ? { action, email: ownerEmail, document, challengeId: challenge?.id, code }
        : { action, email: ownerEmail, document })
      if (response.status === 404) { saveOwnerRequest(null); onClose(); return }
      if (!response.ok || !result.success) {
        if (Number.isFinite(result.retryAfter)) setWait(result.retryAfter)
        if (result.challengeInvalidated) { setChallenge(null); setCode('') }
        if (action === 'verify') {
          setCode('')
          codeInput.current?.focus()
          // A delivery failure consumes the code. A mismatch does not, unless
          // the server's attempt limit was reached; the user may retry or resend.
          if (response.status === 503) setChallenge(null)
        }
        setError(result.error || 'Something went wrong. Please try again.')
        return
      }
      if (action === 'request') {
        const time = Date.now()
        setNow(time)
        setWait(result.resendAfter || 60)
        setCode('')
        setChallenge({
          id: result.challengeId,
          reference: result.reference || result.challengeId.slice(-6).toUpperCase(),
          expiresAt: time + (result.expiresIn || 600) * 1000,
        })
        setMessage('Verification email sent. Use the code from the email with the matching reference.')
      } else {
        setChallenge(null)
        setCode('')
        setDelivered(true)
        setMessage('Your requested PDF files have been sent to your verified email address.')
      }
    } catch {
      setError('Could not connect to the secure service. Check your connection and try again.')
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  function submit(event) {
    event.preventDefault()
    if (challenge && expirySeconds === 0) return
    perform(challenge ? 'verify' : 'request')
  }

  if (!authorized) return openingError ? (
    <main className="owner-portal">
      <section className="owner-documents-panel owner-connection-error">
        <h1>Unable to open this page</h1>
        <p>Please check your connection and try again.</p>
        <button type="button" className="owner-primary" onClick={() => setOpenAttempt(n => n + 1)}>Try again</button>
        <button type="button" className="owner-text-button" onClick={onClose}>Back to website</button>
      </section>
    </main>
  ) : null

  return (
    <main className="owner-portal" aria-labelledby="owner-documents-heading">
      <div className="owner-portal-shell">
        <button type="button" className="owner-return" onClick={closePortal} disabled={busy}>
          <FiArrowLeft aria-hidden="true" /> Back to website
        </button>
        <section className="owner-documents-panel">
          <div className="owner-portal-header">
            <div className="owner-lock-icon"><FiLock aria-hidden="true" /></div>
            <div>
              <h1 id="owner-documents-heading">Private documents</h1>
              <p>Verify your email to receive your files.</p>
            </div>
          </div>
          {delivered ? (
            <div className="owner-delivery-success" role="status">
              <FiCheckCircle aria-hidden="true" />
              <h2>Documents sent</h2>
              <p>{message}</p>
              <button type="button" className="owner-primary" onClick={changeDetails}>Request another document</button>
            </div>
          ) : <>
            <form onSubmit={submit} className="owner-form">
              <div className="owner-field">
                <label htmlFor="owner-document-selection">Document</label>
                <div className="owner-input-wrap"><FiFileText aria-hidden="true" />
                  <select id="owner-document-selection" value={document} disabled={busy || Boolean(challenge)} onChange={e => setDocument(e.target.value)}>
                    <option value="both">Résumé &amp; project portfolio</option>
                    <option value="resume">Résumé (PDF)</option>
                    <option value="portfolio">Project portfolio (PDF)</option>
                  </select>
                </div>
              </div>
              <div className="owner-field">
                <label htmlFor="owner-document-email">Authorized email</label>
                <div className="owner-input-wrap"><FiMail aria-hidden="true" />
                  <input id="owner-document-email" ref={emailInput} type="email" value={email}
                    placeholder="you@gmail.com" autoComplete="email" required maxLength={254}
                    disabled={busy || Boolean(challenge)} onChange={e => { setEmail(e.target.value); setError('') }} />
                </div>
              </div>
              {challenge && <div className="owner-code-section">
                <div className="owner-reference">
                  <span>Request reference <strong>{challenge.reference}</strong></span>
                  <span className="owner-clock"><FiClock aria-hidden="true" /> {expirySeconds ? countdown(expirySeconds) : 'Expired'}</span>
                </div>
                <label htmlFor="owner-document-code">8-digit verification code</label>
                <input id="owner-document-code" ref={codeInput} type="password" inputMode="numeric"
                  autoComplete="one-time-code" pattern="[0-9]{8}" required maxLength={8}
                  placeholder="Enter verification code" className="owner-code" value={code} disabled={busy || expirySeconds === 0}
                  onChange={e => setCode(e.target.value.replace(/[^0-9]/g, ''))} />
                <p className="owner-code-hint">Look in Inbox, Spam or All Mail. If the sender and recipient are the same, also check Sent. Match the reference above.</p>
              </div>}
              <button type="submit" className="owner-primary"
                disabled={busy || (challenge ? code.length !== 8 || expirySeconds === 0 : retrySeconds > 0)}>
                <FiMail aria-hidden="true" /> {busy ? 'Please wait…' : challenge ? 'Verify & email PDFs' : retrySeconds ? `Request code in ${countdown(retrySeconds)}` : 'Send verification code'}
              </button>
              {challenge && <div className="owner-actions">
                <button type="button" className="owner-secondary" disabled={busy || retrySeconds > 0} onClick={() => perform('request')}>
                  <FiRefreshCw aria-hidden="true" /> {retrySeconds ? `Resend in ${countdown(retrySeconds)}` : 'Resend code'}
                </button>
                <button type="button" className="owner-text-button" disabled={busy} onClick={changeDetails}>Change details</button>
              </div>}
            </form>
            {message && <p className="owner-notice" role="status">{message}</p>}
            {error && <p className="owner-error" role="alert">{error}</p>}
          </>}
          <footer className="owner-privacy"><FiShield aria-hidden="true" /> Private link · Email verification required</footer>
        </section>
      </div>
    </main>
  )
}
