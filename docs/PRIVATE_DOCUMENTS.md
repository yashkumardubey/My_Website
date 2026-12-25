# Private owner documents (résumé and project portfolio)

The concealed owner dialog is part of the existing website and delivers selected PDF(s) **only as email attachments after OTP verification**. The API never returns file contents. There is no advertised owner navigation item, hero button, command-palette entry or standalone private URL. The hidden gesture only reveals a password-style gate; the random 256-bit access key establishes a signed, short-lived HttpOnly session, and the API independently authorizes every document request. The feature is disabled until configured. Student resources are unchanged.

## Deployment

1. In the existing Vercel project, create or connect a **Private Vercel Blob** store (Storage → Blob → Private). The project integration supplies the server-only `BLOB_READ_WRITE_TOKEN`. No Redis or separate database account is needed. Never use a public Blob store.
2. In Vercel project settings, add server-only environment variables:
   - `OWNER_DOWNLOAD_EMAILS`: exactly the two authorized owner Gmail addresses, comma separated.
   - `OWNER_DOWNLOAD_SECRET`: a fresh random 32-byte hex string, generated with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
   - `OWNER_PORTAL_KEY_HASH`: SHA-256 hex digest of a random 32-byte hex access key. Share the key only with the owner; never put it in a URL or commit it. On the ordinary homepage, tap the top-left profile photo five times within five seconds to reveal the owner access dialog. The gesture is only a concealed entry point, not security. A correct key establishes a signed, 30-minute, host-only HttpOnly/Secure/SameSite=Strict cookie scoped to the document API. After refreshing, repeat the gesture to resume the session. An invalid/expired session must unlock again. The retired /access route returns to the public homepage and strips any old fragment before analytics. Closing clears the cookie. The current tab retains non-secret challenge metadata until expiry or completion; it never stores the OTP or access key in browser storage. Rotating the digest invalidates sessions. A custom, unique passphrase of 20–128 printable ASCII characters is also accepted by the browser: it derives a 32-byte bearer with PBKDF2-HMAC-SHA256 (600,000 iterations, site-specific salt). For a passphrase, configure the SHA-256 of the derived hex bearer rather than the SHA-256 of the raw passphrase. Use the offline helper below; never use an email password or a passphrase shared in chat. Existing 64-digit hexadecimal keys still work as before.

   For a custom passphrase, run this in Bash from the project directory. Save only the resulting digest in the private Vercel `OWNER_PORTAL_KEY_HASH` environment variable and redeploy. Keep the passphrase itself in your password manager.

   ```bash
   read -rsp 'Private access key: ' owner_key; printf '\\n'
   printf '%s' "$owner_key" | node scripts/owner-key-hash.js
   unset owner_key
   ```
   - `BLOB_READ_WRITE_TOKEN`: server-only token for the private Vercel Blob store.
   - For **Zoho Mail**, set `OWNER_MAIL_PROVIDER=zoho`, `ZOHO_MAIL_USER` (full Zoho email address), `ZOHO_MAIL_APP_PASSWORD` (an application password generated in the Zoho account), `ZOHO_SMTP_HOST` (exact SMTP hostname from the account settings) and `ZOHO_SMTP_PORT` (465 implicit TLS or 587 mandatory STARTTLS). For example, paid organization accounts typically use `smtppro.zoho.com` and personal accounts use `smtp.zoho.com`, with regional variants. Verify the exact hostname in [Zoho Mail SMTP settings](https://www.zoho.com/mail/help/zoho-smtp.html).
   - Alternatively, set `OWNER_MAIL_PROVIDER=gmail` and use existing server-only `GMAIL_USER` and `GMAIL_APP_PASSWORD`.
   - The authenticated sender is separate from the two authorized receiving Gmail accounts. Never enter mail passwords on the public site, in source code, or in shared messages. Zoho is used only for private document delivery; the existing contact/collaboration mail flow is unchanged. A partially configured Zoho setup fails closed instead of sending via Gmail.
3. On a trusted machine, configure the gitignored `.env.local` file with the private Blob token, exact two-owner email allowlist and the same OTP/encryption secret as production. Keep your two latest PDFs outside the repository's public tree. Run `npm ci` and:
   ```sh
   node scripts/provision-owner-documents.js "/private/Yash_Kumar_Dubey_Resume.pdf" "/private/Yash_Kumar_Dubey_Project_Portfolio.pdf"
   ```
   This validates both PDFs, encrypts them with AES-256-GCM as a single authenticated package, writes only to private Blob storage, and verifies the decrypted bytes. Never commit either PDF, `.env.local`, the OTP secret or credentials.
4. Deploy the new build. Open the normal homepage, use the concealed logo gesture, then enter your owner access key. Select one or both, enter an allowed Gmail address and request the verification code. Enter the eight-digit code within ten minutes. Confirm the attachment(s) arrive. Repeat with the other allowed account; an unauthorized address, expired code, incorrect code, replay and old direct PDF URL should not deliver a document.

## Security and operation

- A strict server-side two-address allowlist, server-generated 8-digit OTP, keyed HMAC, ten-minute expiry, five failed attempts, one-time atomic verification and per-account issuance limits (one per minute and at most three per hour).
- The code is bound to the owner email, requested document(s) and random challenge ID. OTP state persists in one bounded private Blob per HMAC-derived owner identity; consistent origin reads and ETag compare-and-swap make issuance, failed-attempt counting and one-time consumption atomic across Vercel instances. A newer issued code revokes the old one. Each email has a matching request reference, and the resend action exposes the server-issued cooldown, including the hourly limit. Only allowlisted recipients can receive the OTP or PDF.
- An SMTP failure after verification consumes the code; request a fresh code rather than allowing replay. The service fails closed if configuration, Blob storage, conditional writes, or SMTP fails.
- Use separate private Blob stores and independent secrets for production and previews, or leave the preview feature disabled. Rotating the secret revokes old OTPs and requires re-provisioning the encrypted PDF package; never delete active OTP state during normal operation. The provider credentials and private PDFs must never enter frontend variables or public git. Use an application password for the Zoho sender, not its primary mailbox password. Do not log secrets or OTPs.
- The old public résumé is removed from the current tree and service-worker precache. It was published previously; older git history, cached deployments and downloaded copies may still contain it. Removing a route does not revoke copied PDFs. Review past deployments and repository history separately if needed; do not rewrite shared history without an explicit maintenance plan.
