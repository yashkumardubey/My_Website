import React, { useEffect, useRef, useState } from 'react'
import { FiDownload, FiLock, FiX, FiMail } from 'react-icons/fi'
import './OwnerDocuments.css'

export const OPEN_OWNER_DOCUMENTS = 'owner-documents:open'
export function openOwnerDocuments() {
  window.dispatchEvent(new CustomEvent(OPEN_OWNER_DOCUMENTS))
}

export default function OwnerDocuments() {
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [document, setDocument] = useState('both')
  const [code, setCode] = useState('')
  const [challenge, setChallenge] = useState(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const trigger = useRef(null)
  const emailInput = useRef(null)
  const codeInput = useRef(null)
  const pending = useRef(false)

  useEffect(() => {
    const show = () => setOpen(true)
    window.addEventListener(OPEN_OWNER_DOCUMENTS, show)
    return () => window.removeEventListener(OPEN_OWNER_DOCUMENTS, show)
  }, [])
  useEffect(() => {
    if (open) (challenge ? codeInput.current : emailInput.current)?.focus()
  }, [open, challenge])

  function reset() {
    setCode('')
    setChallenge(null)
    setMessage('')
    setError('')
  }

  async function submit(event) {
    event.preventDefault()
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setMessage('')
    setError('')
    try {
      const action = challenge ? 'verify' : 'request'
      const response = await fetch('/api/owner-documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(challenge
          ? { action, email, document, challengeId: challenge, code }
          : { action, email, document }),
      })
      const result = await response.json()
      if (!response.ok || !result.success) {
        setError(result.error || 'Something went wrong. Please try again.')
        return
      }
      if (action === 'request') {
        setChallenge(result.challengeId)
        setMessage('Check your email for the eight-digit code. It expires in 10 minutes.')
      } else {
        reset()
        setEmail('')
        setMessage('Your requested PDF(s) have been sent to your verified email address.')
      }
    } catch {
      setError('Could not connect to the secure download service. Please try again.')
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  return (
    <div className="owner-documents" id="owner-documents">
      <button type="button" ref={trigger} className="btn btn-secondary" aria-expanded={open}
        aria-controls={open ? "owner-documents-panel" : undefined} onClick={() => setOpen(!open)} disabled={busy}>
        <FiDownload aria-hidden="true" /> Download résumé / portfolio
      </button>
      {open && (
        <section className="owner-documents-panel" id="owner-documents-panel" aria-labelledby="owner-documents-heading">
          <div className="owner-documents-heading">
            <h2 id="owner-documents-heading"><FiLock aria-hidden="true" /> Private documents</h2>
            <button className="owner-documents-close" type="button" aria-label="Close private downloads" disabled={busy}
              onClick={() => { setOpen(false); reset(); setEmail(''); trigger.current?.focus() }}><FiX aria-hidden="true" /></button>
          </div>
          <p>Authorized owner accounts only. Verify your email to receive the selected PDF files in your inbox.</p>
          <form onSubmit={submit}>
            <label htmlFor="owner-document-selection">Document</label>
            <select id="owner-document-selection" value={document} disabled={busy || Boolean(challenge)} onChange={e => setDocument(e.target.value)}>
              <option value="both">Résumé &amp; project portfolio</option>
              <option value="resume">Résumé (PDF)</option>
              <option value="portfolio">Project portfolio (PDF)</option>
            </select>
            <label htmlFor="owner-document-email">Authorized email address</label>
            <input id="owner-document-email" ref={emailInput} type="email" value={email}
              autoComplete="email" required maxLength={254} disabled={busy || Boolean(challenge)}
              onChange={e => setEmail(e.target.value)} />
            {challenge && <>
              <label htmlFor="owner-document-code">Verification code</label>
              <input id="owner-document-code" ref={codeInput} type="text" inputMode="numeric"
                autoComplete="one-time-code" pattern="[0-9]{8}" required maxLength={8}
                value={code} disabled={busy} onChange={e => setCode(e.target.value.replace(/[^0-9]/g, ''))} />
            </>}
            <button type="submit" className="btn btn-primary" disabled={busy}>
              <FiMail aria-hidden="true" /> {busy ? 'Please wait…' : challenge ? 'Verify & email PDF(s)' : 'Send verification code'}
            </button>
            {challenge && <button type="button" className="owner-documents-reset" disabled={busy} onClick={reset}>Change email or request a new code</button>}
          </form>
          {message && <p className="owner-documents-message" role="status">{message}</p>}
          {error && <p className="owner-documents-error" role="alert">{error}</p>}
        </section>
      )}
    </div>
  )
}
