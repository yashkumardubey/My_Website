import { describe, expect, it } from 'vitest'
import { readOwnerMailConfig, classifyOwnerMailFailure } from './owner-mail-config.js'

const zoho = {
  OWNER_MAIL_PROVIDER: 'zoho',
  ZOHO_SMTP_HOST: 'smtp.zoho.in',
  ZOHO_SMTP_PORT: '465',
  ZOHO_MAIL_USER: 'sender@example.com',
  ZOHO_MAIL_APP_PASSWORD: 'test-only-fake-secret',
}

describe('private document SMTP configuration', () => {
  it('uses authenticated Zoho sender and implicit TLS on port 465', () => {
    const config = readOwnerMailConfig(zoho)
    expect(config.from).toBe('sender@example.com')
    expect(config.transport).toMatchObject({ host: 'smtp.zoho.in', port: 465, secure: true, requireTLS: false, disableFileAccess: true, disableUrlAccess: true,
      auth: { user: zoho.ZOHO_MAIL_USER, pass: zoho.ZOHO_MAIL_APP_PASSWORD } })
  })
  it('accepts organization SMTP host with mandatory TLS on port 587', () => {
    expect(readOwnerMailConfig({ ...zoho, ZOHO_SMTP_HOST: 'smtppro.zoho.com', ZOHO_SMTP_PORT: '587' }).transport)
      .toMatchObject({ host: 'smtppro.zoho.com', port: 587, secure: false, requireTLS: true })
  })
  it('never falls back to Gmail when a selected Zoho configuration is incomplete', () => {
    expect(() => readOwnerMailConfig({ ...zoho, ZOHO_MAIL_APP_PASSWORD: '', GMAIL_USER: 'owner@gmail.com', GMAIL_APP_PASSWORD: 'fake' })).toThrow()
  })
  it('rejects an unrecognized endpoint, insecure port, and invalid sender', () => {
    expect(() => readOwnerMailConfig({ ...zoho, ZOHO_SMTP_HOST: 'smtp.zoho.com.evil.example' })).toThrow()
    expect(() => readOwnerMailConfig({ ...zoho, ZOHO_SMTP_PORT: '25' })).toThrow()
    expect(() => readOwnerMailConfig({ ...zoho, ZOHO_MAIL_USER: 'bad\r\n@example.com' })).toThrow()
  })
  it('retains Gmail support if Zoho is not selected', () => {
    expect(readOwnerMailConfig({ GMAIL_USER: 'owner@gmail.com', GMAIL_APP_PASSWORD: 'test-only' }).transport)
      .toMatchObject({ host: 'smtp.gmail.com', port: 587, requireTLS: true })
  })
  it('logs only allowlisted SMTP error categories and numeric error status', () => {
    expect(classifyOwnerMailFailure({ code: 'EAUTH', responseCode: 535, message: 'sensitive text', response: 'private response' }))
      .toEqual({ code: 'EAUTH', responseCode: 535 })
    expect(classifyOwnerMailFailure({ code: 'unknown-sensitive-value', responseCode: 'private value' }))
      .toEqual({ code: 'UNKNOWN', responseCode: null })
  })
})
