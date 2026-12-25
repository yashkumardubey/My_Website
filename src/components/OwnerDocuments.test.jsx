import React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import OwnerDocuments from './OwnerDocuments'
import { retireLegacyOwnerEntry } from '../owner-entry'

const ACCESS = 'a'.repeat(64)
const firstChallenge = 'b'.repeat(48)
const reply = (result, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => result })
const opened = () => reply({ success: true })

beforeEach(() => sessionStorage.clear())

describe('hidden owner download form', () => {
  it('requires private key and OTP verification, then emails instead of linking PDFs', async () => {
    const user = userEvent.setup()
    const fetcher = vi.spyOn(global, 'fetch')
      .mockResolvedValueOnce(opened())
      .mockResolvedValueOnce(reply({ success: true, challengeId: firstChallenge, reference: 'BBBBBB', resendAfter: 60, expiresIn: 600 }))
      .mockResolvedValueOnce(reply({ success: true }))
    try {
      render(<OwnerDocuments accessKey={ACCESS} onClose={vi.fn()} />)
      await user.type(await screen.findByLabelText(/authorized email/i), 'owner@example.com')
      expect(screen.getByRole('option', { name: 'Resume and portfolio' })).toHaveValue('both')
      expect(screen.getByRole('option', { name: 'Resume (PDF)' })).toHaveValue('resume')
      expect(screen.getByRole('option', { name: 'Project portfolio (PDF)' })).toHaveValue('portfolio')
      await user.selectOptions(screen.getByLabelText('Document'), 'portfolio')
      await user.click(screen.getByRole('button', { name: /send verification code/i }))
      const code = await screen.findByLabelText(/verification code/i)
      expect(code).toHaveAttribute('type', 'password')
      expect(screen.getByLabelText(/authorized email/i)).toBeDisabled()
      expect(screen.getByText('BBBBBB')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /resend in/i })).toBeDisabled()
      await user.type(code, '12345678')
      await user.click(screen.getByRole('button', { name: /verify & email/i }))
      expect(await screen.findByText(/sent to your verified email/i)).toBeInTheDocument()
      expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({ action: 'open' })
      expect(JSON.parse(fetcher.mock.calls[1][1].body)).toEqual({ action: 'request', email: 'owner@example.com', document: 'portfolio' })
      expect(JSON.parse(fetcher.mock.calls[2][1].body)).toEqual({ action: 'verify', email: 'owner@example.com', document: 'portfolio', challengeId: firstChallenge, code: '12345678' })
      expect(fetcher.mock.calls.every(([, opts]) => opts.headers.Authorization === 'Bearer ' + ACCESS && opts.cache === 'no-store')).toBe(true)
      expect(screen.queryByRole('link')).not.toBeInTheDocument()
    } finally { fetcher.mockRestore() }
  })

  it('silently closes for an invalid private key without rendering the owner form', async () => {
    const onClose = vi.fn()
    const fetcher = vi.spyOn(global, 'fetch').mockResolvedValueOnce(reply({ error: 'Not found.' }, 404))
    try {
      render(<OwnerDocuments accessKey={ACCESS} onClose={onClose} />)
      await waitFor(() => expect(onClose).toHaveBeenCalled())
      expect(screen.queryByText('Private documents')).not.toBeInTheDocument()
      expect(screen.queryByLabelText(/authorized email/i)).not.toBeInTheDocument()
    } finally { fetcher.mockRestore() }
  })

  it('shows an authorization error without entering the code step', async () => {
    const user = userEvent.setup()
    const fetcher = vi.spyOn(global, 'fetch').mockResolvedValueOnce(opened())
      .mockResolvedValueOnce(reply({ error: 'Restricted to authorized owner accounts.' }, 403))
    try {
      render(<OwnerDocuments accessKey={ACCESS} onClose={vi.fn()} />)
      await user.type(await screen.findByLabelText(/authorized email/i), 'visitor@example.com')
      await user.click(screen.getByRole('button', { name: /send verification code/i }))
      expect(await screen.findByRole('alert')).toHaveTextContent(/restricted/i)
      expect(screen.queryByLabelText(/verification code/i)).not.toBeInTheDocument()
    } finally { fetcher.mockRestore() }
  })

  it('resends without asking for the email again and preserves the current challenge if cooldown blocks it', async () => {
    const user = userEvent.setup()
    const fetcher = vi.spyOn(global, 'fetch').mockResolvedValueOnce(opened())
      .mockResolvedValueOnce(reply({ success: true, challengeId: firstChallenge, reference: 'BBBBBB', resendAfter: 1, expiresIn: 600 }))
      .mockResolvedValueOnce(reply({ error: 'Please wait before requesting another code.', retryAfter: 60 }, 429))
    try {
      render(<OwnerDocuments accessKey={ACCESS} onClose={vi.fn()} />)
      await user.type(await screen.findByLabelText(/authorized email/i), 'owner@example.com')
      await user.click(screen.getByRole('button', { name: /send verification code/i }))
      await user.type(await screen.findByLabelText(/verification code/i), '12345678')
      const resend = await screen.findByRole('button', { name: /^resend code$/i }, { timeout: 3500 })
      await user.click(resend)
      expect(await screen.findByRole('alert')).toHaveTextContent(/please wait/i)
      expect(screen.getByText('BBBBBB')).toBeInTheDocument()
      expect(screen.getByLabelText(/verification code/i)).toHaveValue('12345678')
      expect(screen.getByRole('button', { name: /resend in/i })).toBeDisabled()
      expect(JSON.parse(fetcher.mock.calls[2][1].body)).toEqual({ action: 'request', email: 'owner@example.com', document: 'both' })
    } finally { fetcher.mockRestore() }
  }, 10000)

  it('restores pending request metadata after a reload with the secure session, without retaining the code or bearer', async () => {
    const user = userEvent.setup()
    const fetcher = vi.spyOn(global, 'fetch').mockResolvedValueOnce(opened())
      .mockResolvedValueOnce(reply({ success: true, challengeId: firstChallenge, reference: 'BBBBBB', resendAfter: 60, expiresIn: 600 }))
      .mockResolvedValueOnce(opened()).mockResolvedValueOnce(reply({ success: true }))
    try {
      const view = render(<OwnerDocuments accessKey={ACCESS} onClose={vi.fn()} />)
      await user.type(await screen.findByLabelText(/authorized email/i), 'owner@example.com')
      await user.click(screen.getByRole('button', { name: /send verification code/i }))
      await user.type(await screen.findByLabelText(/verification code/i), '12345678')
      const saved = sessionStorage.getItem('owner-document-request-v1')
      expect(saved).toContain('BBBBBB')
      expect(saved).not.toContain('12345678')
      expect(saved).not.toContain(ACCESS)
      view.unmount()
      render(<OwnerDocuments accessKey={null} onClose={vi.fn()} />)
      expect(await screen.findByText('BBBBBB')).toBeInTheDocument()
      expect(screen.getByLabelText(/verification code/i)).toHaveValue('')
      expect(screen.getByLabelText(/authorized email/i)).toHaveValue('owner@example.com')
      expect(fetcher.mock.calls[2][1].headers.Authorization).toBeUndefined()
      await user.type(screen.getByLabelText(/verification code/i), '12345678')
      await user.click(screen.getByRole('button', { name: /verify & email/i }))
      expect(await screen.findByText(/sent to your verified email/i)).toBeInTheDocument()
      expect(sessionStorage.getItem('owner-document-request-v1')).toBeNull()
    } finally { fetcher.mockRestore() }
  })

  it('shows a connection retry instead of silently returning to the homepage on transient failures', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    const fetcher = vi.spyOn(global, 'fetch').mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(opened())
    try {
      render(<OwnerDocuments accessKey={ACCESS} onClose={onClose} />)
      expect(await screen.findByText('Unable to open this page')).toBeInTheDocument()
      expect(onClose).not.toHaveBeenCalled()
      await user.click(screen.getByRole('button', { name: 'Try again' }))
      expect(await screen.findByRole('heading', {name:'Private documents'})).toBeInTheDocument()
    } finally { fetcher.mockRestore() }
  })

  it('retires the standalone entry and removes the old secret fragment before analytics', () => {
    const history = { replaceState: vi.fn() }
    expect(retireLegacyOwnerEntry({ pathname: '/access', hash: '#' + ACCESS }, history)).toBe(true)
    expect(history.replaceState).toHaveBeenCalledWith(null, '', '/')
    expect(retireLegacyOwnerEntry({ pathname: '/', hash: '#about' }, history)).toBe(false)
    expect(retireLegacyOwnerEntry({ pathname: '/access', hash: '' }, history)).toBe(true)
  })
})
