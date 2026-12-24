/**
 * Server-only mail configuration for private document delivery.
 * Never expose these values through frontend environment variables.
 */
const ZOHO_HOST = /^(?:smtp|smtppro)\.zoho\.(?:com|in|eu|com\.au|jp|ca|sa)$/
const ADDRESS = /^[^\s<>"(),;:@]+@[^\s<>"(),;:@]+\.[a-z]{2,}$/i
const SMTP_ERRORS = new Set(['EAUTH', 'ECONNECTION', 'ECONNREFUSED', 'ETIMEDOUT', 'ESOCKET', 'ETLS', 'EENVELOPE', 'EMESSAGE', 'EDNS', 'ESTREAM', 'EPROTOCOL'])

// Diagnostic information must not include SMTP response text, credentials,
// recipient addresses, OTPs, attachment names, or message contents.
export function classifyOwnerMailFailure(error) {
  return {
    code: SMTP_ERRORS.has(error?.code) ? error.code : 'UNKNOWN',
    responseCode: Number.isInteger(error?.responseCode) && error.responseCode >= 400 && error.responseCode <= 599
      ? error.responseCode : null,
  }
}

export function readOwnerMailConfig(env = process.env) {
  const provider = (env.OWNER_MAIL_PROVIDER || 'gmail').trim().toLowerCase()
  let host, port, user, pass
  if (provider === 'zoho') {
    host = (env.ZOHO_SMTP_HOST || '').trim().toLowerCase()
    const configuredPort = String(env.ZOHO_SMTP_PORT || '465').trim()
    if (!ZOHO_HOST.test(host) || !['465', '587'].includes(configuredPort)) {
      throw new Error('Invalid Zoho SMTP host or TLS port')
    }
    port = Number(configuredPort)
    user = (env.ZOHO_MAIL_USER || '').trim()
    pass = env.ZOHO_MAIL_APP_PASSWORD
  } else if (provider === 'gmail') {
    host = 'smtp.gmail.com'
    port = 587
    user = (env.GMAIL_USER || '').trim()
    pass = env.GMAIL_APP_PASSWORD
  } else {
    throw new Error('Invalid private mail provider')
  }
  if (!ADDRESS.test(user) || !pass) throw new Error('Private mail configuration missing')
  return {
    from: user,
    transport: {
      host, port,
      secure: port === 465,
      requireTLS: port === 587,
      auth: { user, pass },
      disableFileAccess: true,
      disableUrlAccess: true,
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    },
  }
}
