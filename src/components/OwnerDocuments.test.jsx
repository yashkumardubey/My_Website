import React from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import OwnerDocuments from './OwnerDocuments'

describe('owner download form', () => {
  it('requires OTP verification and requests delivery without a direct PDF link', async () => {
    const user = userEvent.setup()
    const fetcher = vi.spyOn(global, 'fetch')
      .mockResolvedValueOnce({ ok: true, json: async () => ({ success: true, challengeId: 'a'.repeat(48) }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ success: true }) })
    try {
      render(<OwnerDocuments />)
      await user.click(screen.getByRole('button', { name: /download résumé/i }))
      await user.type(screen.getByLabelText(/authorized email/i), 'owner@example.com')
      await user.selectOptions(screen.getByLabelText('Document'), 'portfolio')
      await user.click(screen.getByRole('button', { name: /send verification code/i }))
      const code = await screen.findByLabelText(/verification code/i)
      expect(screen.getByLabelText(/authorized email/i)).toBeDisabled()
      await user.type(code, '12345678')
      await user.click(screen.getByRole('button', { name: /verify & email/i }))
      expect(await screen.findByText(/sent to your verified email/i)).toBeInTheDocument()
      expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({ action: 'request', email: 'owner@example.com', document: 'portfolio' })
      expect(JSON.parse(fetcher.mock.calls[1][1].body)).toEqual({ action: 'verify', email: 'owner@example.com', document: 'portfolio', challengeId: 'a'.repeat(48), code: '12345678' })
      expect(screen.queryByRole('link')).not.toBeInTheDocument()
    } finally {
      fetcher.mockRestore()
    }
  })

  it('shows an authorization error without entering the code step', async () => {
    const user = userEvent.setup()
    const fetcher = vi.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: false, json: async () => ({ error: 'Restricted to authorized owner accounts.' }),
    })
    try {
      render(<OwnerDocuments />)
      await user.click(screen.getByRole('button', { name: /download résumé/i }))
      await user.type(screen.getByLabelText(/authorized email/i), 'visitor@example.com')
      await user.click(screen.getByRole('button', { name: /send verification code/i }))
      expect(await screen.findByRole('alert')).toHaveTextContent(/restricted/i)
      expect(screen.queryByLabelText(/verification code/i)).not.toBeInTheDocument()
    } finally {
      fetcher.mockRestore()
    }
  })
})
