import React, { useEffect, useRef, useState } from 'react'
import { FiLock, FiX } from 'react-icons/fi'
import OwnerDocuments from './OwnerDocuments'
import { callOwner } from '../owner-api'
import { deriveOwnerBearer, isOwnerKeyInput } from '../owner-access-key'
import { saveOwnerRequest } from '../owner-session'
import './OwnerDocuments.css'

export default function OwnerAccessDialog({ onDismiss }) {
  const dialog = useRef(null)
  const field = useRef(null)
  const alive = useRef(false)
  const pending = useRef(false)
  const [phase, setPhase] = useState('checking')
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const previouslyFocused = document.activeElement
    const element = dialog.current
    if (typeof element?.showModal === 'function') element.showModal()
    else element?.setAttribute('open', '')
    alive.current = true
    let active = true
    callOwner(null, { action: 'open' }).then(({ response, result }) => {
      if (!active) return
      setPhase(response.ok && result.success ? 'authorized' : 'locked')
      if (!response.ok && response.status !== 404) setError('Unable to connect. Try again.')
    }).catch(() => {
      if (active) { setPhase('locked'); setError('Unable to connect. Try again.') }
    })
    return () => {
      active = false
      alive.current = false
      if (element?.open && typeof element.close === 'function') element.close()
      previouslyFocused?.focus?.()
    }
  }, [])

  useEffect(() => { if (phase === 'locked') field.current?.focus() }, [phase])

  async function unlock(event) {
    event.preventDefault()
    if (pending.current) return
    if (!isOwnerKeyInput(key)) {
      setError('Enter your private owner access key.')
      return
    }
    pending.current = true
    setBusy(true)
    setError('')
    try {
      const bearer = await deriveOwnerBearer(key)
      if (!alive.current) return
      const { response, result } = await callOwner(bearer, { action: 'open' })
      if (!alive.current) return
      if (response.ok && result.success) {
        setKey('')
        // Only the HttpOnly session cookie is used after unlocking.
        setPhase('authorized')
      } else {
        setKey('')
        setError(response.status === 429 ? 'Too many attempts. Please wait before trying again.' :
          response.status === 404 ? 'Incorrect access key.' : 'Unable to connect. Try again.')
        field.current?.focus()
      }
    } catch {
      if (alive.current) setError('Unable to connect. Try again.')
    } finally {
      pending.current = false
      if (alive.current) setBusy(false)
    }
  }

  async function dismiss() {
    if (pending.current) return
    saveOwnerRequest(null)
    if (phase === 'authorized') {
      // Escape closes and locks an opened session, just like the visible close control.
      try { await callOwner(null, { action: 'close' }) } catch { /* Session expiration remains enforced. */ }
    }
    onDismiss()
  }

  return (
    <dialog ref={dialog} className="owner-access-dialog" aria-label="Owner access"
      onCancel={event => { event.preventDefault(); dismiss() }}>
      {phase === 'authorized' ? <OwnerDocuments accessKey={null} onClose={onDismiss} /> :
        <div className="owner-portal owner-gate">
          <section className="owner-documents-panel">
            <div className="owner-portal-header">
              <div className="owner-lock-icon"><FiLock aria-hidden="true" /></div>
              <div><h1>Owner access</h1><p>Enter your private access key.</p></div>
              <button type="button" className="owner-gate-dismiss" aria-label="Close" onClick={dismiss} disabled={busy}><FiX aria-hidden="true" /></button>
            </div>
            {phase === 'checking' ? <p role="status">Checking access…</p> :
              <form className="owner-form" onSubmit={unlock}>
                <div className="owner-field">
                  <label htmlFor="owner-access-key">Access key</label>
                  <input id="owner-access-key" ref={field} className="owner-key-input" type="password"
                    autoComplete="off" spellCheck={false} autoCapitalize="none" maxLength={128}
                    required value={key} disabled={busy} onChange={e => { setKey(e.target.value); setError('') }} />
                </div>
                <button type="submit" className="owner-primary" disabled={busy}>{busy ? 'Checking…' : 'Unlock'}</button>
              </form>}
            {error && <p className="owner-error" role="alert">{error}</p>}
          </section>
        </div>}
    </dialog>
  )
}
