import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { webcrypto, pbkdf2Sync } from 'node:crypto'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import OwnerAccessDialog from './OwnerAccessDialog'
import Navigation from './Navigation'
import { owner } from '../config/site'

const ACCESS = 'a'.repeat(64)
const BAD = 'b'.repeat(64)
const reply = (result, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => result })
const ok = () => reply({ success: true })
const rejected = () => reply({ error: 'Not found.' }, 404)

beforeEach(() => sessionStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('concealed owner access in the public site', () => {
  it('keeps the normal logo and public navigation; one to four taps do not reveal the gate', () => {
    const open = vi.fn()
    render(<Navigation isDark={false} setIsDark={vi.fn()} activeSection="about" onOwnerAccess={open} />)
    const logo = screen.getByRole('link', { name: `Go to top - ${owner.name}` })
    for (let n = 0; n < 4; n++) fireEvent.click(logo)
    expect(open).not.toHaveBeenCalled()
    expect(screen.queryByText(/private documents|owner access/i)).not.toBeInTheDocument()
    fireEvent.click(logo)
    expect(open).toHaveBeenCalledTimes(1)
  })

  it('expires the gesture window rather than accumulating clicks from ordinary navigation', () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1000)
    const open = vi.fn()
    render(<Navigation isDark={false} setIsDark={vi.fn()} activeSection="about" onOwnerAccess={open} />)
    const logo = screen.getByRole('link', { name: `Go to top - ${owner.name}` })
    for (let n = 0; n < 4; n++) fireEvent.click(logo)
    clock.mockReturnValue(7000)
    fireEvent.click(logo)
    expect(open).not.toHaveBeenCalled()
    for (let n = 0; n < 4; n++) fireEvent.click(logo)
    expect(open).toHaveBeenCalledTimes(1)
  })

  it('does not reveal documents with the gesture or a wrong key; uses only the secure cookie after unlocking', async () => {
    const user = userEvent.setup()
    const fetcher = vi.spyOn(global, 'fetch')
      .mockResolvedValueOnce(rejected())
      .mockResolvedValueOnce(rejected())
      .mockResolvedValueOnce(ok())
      .mockResolvedValueOnce(ok())
    render(<OwnerAccessDialog onDismiss={vi.fn()} />)
    const field = await screen.findByLabelText('Access key')
    expect(field).toHaveAttribute('type', 'password')
    expect(screen.queryByLabelText('Authorized email')).not.toBeInTheDocument()
    await user.type(field, BAD)
    await user.click(screen.getByRole('button', { name: 'Unlock' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect access key')
    expect(screen.queryByLabelText('Authorized email')).not.toBeInTheDocument()
    expect(field).toHaveValue('')
    await user.type(field, ACCESS)
    await user.click(screen.getByRole('button', { name: 'Unlock' }))
    expect(await screen.findByLabelText('Authorized email')).toBeInTheDocument()
    expect(screen.queryByLabelText('Access key')).not.toBeInTheDocument()
    expect(fetcher.mock.calls[0][1].headers.Authorization).toBeUndefined()
    expect(fetcher.mock.calls[1][1].headers.Authorization).toBe('Bearer ' + BAD)
    expect(fetcher.mock.calls[2][1].headers.Authorization).toBe('Bearer ' + ACCESS)
    expect(fetcher.mock.calls[3][1].headers.Authorization).toBeUndefined()
    expect(fetcher.mock.calls.every(([, opts]) => opts.credentials === 'same-origin' && opts.cache === 'no-store')).toBe(true)
    expect(sessionStorage.getItem('owner-document-request-v1')).toBeNull()
  })

  it('accepts a long custom key, derives the bearer locally, and never sends the plaintext', async () => {
    // Synthetic test value only; never include an actual owner password.
    const phrase = 'Example-Only-Owner-Password!'
    const expected = pbkdf2Sync(phrase, 'my-website:owner-access:pbkdf2:v1', 600000, 32, 'sha256').toString('hex')
    vi.stubGlobal('crypto', webcrypto)
    const fetcher = vi.spyOn(global, 'fetch').mockReset()
      .mockResolvedValueOnce(rejected())
      .mockResolvedValueOnce(ok())
      .mockResolvedValueOnce(ok())
    try {
      const user = userEvent.setup()
      render(<OwnerAccessDialog onDismiss={vi.fn()} />)
      await user.type(await screen.findByLabelText('Access key'), phrase)
      await user.click(screen.getByRole('button', { name: 'Unlock' }))
      expect(await screen.findByLabelText('Authorized email')).toBeInTheDocument()
      expect(fetcher.mock.calls[1][1].headers.Authorization).toBe('Bearer ' + expected)
      expect(JSON.stringify(fetcher.mock.calls)).not.toContain(phrase)
      expect(sessionStorage.getItem('owner-document-request-v1')).toBeNull()
    } finally { vi.unstubAllGlobals() }
  })

  it('a valid owner session reopens only after the concealed entry is activated and closes without changing the website URL', async () => {
    const user = userEvent.setup()
    const onDismiss = vi.fn()
    const fetcher = vi.spyOn(global, 'fetch').mockResolvedValue(ok())
    const startingUrl = window.location.href
    render(<OwnerAccessDialog onDismiss={onDismiss} />)
    expect(await screen.findByLabelText('Authorized email')).toBeInTheDocument()
    expect(screen.queryByLabelText('Access key')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Close private documents' }))
    await waitFor(() => expect(onDismiss).toHaveBeenCalledTimes(1))
    expect(JSON.parse(fetcher.mock.calls.at(-1)[1].body)).toEqual({ action: 'close' })
    expect(window.location.href).toBe(startingUrl)
  })
})
