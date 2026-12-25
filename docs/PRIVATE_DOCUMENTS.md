# Private owner documents (résumé and project portfolio)

The unlisted private entry form delivers selected PDF(s) **only as an email attachment after OTP verification**. The API never returns file contents. Public navigation, hero and command palette contain no entry point. Both opening the portal and every OTP / document request require a random 256-bit link key in a Bearer authorization header. It is disabled until configured. Student resources are unchanged.

## Deployment

1. In the existing Vercel project, create or connect a **Private Vercel Blob** store (Storage → Blob → Private). The project integration supplies the server-only `BLOB_READ_WRITE_TOKEN`. No Redis or separate database account is needed. Never use a public Blob store.
2. In Vercel project settings, add server-only environment variables:
   - `OWNER_DOWNLOAD_EMAILS`: exactly the two authorized owner Gmail addresses, comma separated.
   - `OWNER_DOWNLOAD_SECRET`: a fresh random 32-byte hex string, generated with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
   - `OWNER_PORTAL_KEY_HASH`: SHA-256 hex digest of a random 32-byte hex access key; distribute the actual key privately as `/access#<key>` and do not commit it. The private entry removes the fragment before mounting analytics and never persists the key in browser storage.
   - `BLOB_READ_WRITE_TOKEN`: server-only token for the private Vercel Blob store.
   - For **Zoho Mail**, set `OWNER_MAIL_PROVIDER=zoho`, `ZOHO_MAIL_USER` (full Zoho email address), `ZOHO_MAIL_APP_PASSWORD` (an application password generated in the Zoho account), `ZOHO_SMTP_HOST` (exact SMTP hostname from the account settings) and `ZOHO_SMTP_PORT` (465 implicit TLS or 587 mandatory STARTTLS). For example, paid organization accounts typically use `smtppro.zoho.com` and personal accounts use `smtp.zoho.com`, with regional variants. Verify the exact hostname in [Zoho Mail SMTP settings](https://www.zoho.com/mail/help/zoho-smtp.html).
   - Alternatively, set `OWNER_MAIL_PROVIDER=gmail` and use existing server-only `GMAIL_USER` and `GMAIL_APP_PASSWORD`.
   - The authenticated sender is separate from the two authorized receiving Gmail accounts. Never enter mail passwords on the public site, in source code, or in shared messages. Zoho is used only for private document delivery; the existing contact/collaboration mail flow is unchanged. A partially configured Zoho setup fails closed instead of sending via Gmail.
3. On a trusted machine, configure the gitignored `.env.local` file with the private Blob token, exact two-owner email allowlist and the same OTP/encryption secret as production. Keep your two latest PDFs outside the repository's public tree. Run `npm ci` and:
   ```sh
   node scripts/provision-owner-documents.js "/private/Yash_Kumar_Dubey_Resume.pdf" "/private/Yash_Kumar_Dubey_Project_Portfolio.pdf"
   ```
   This validates both PDFs, encrypts them with AES-256-GCM as a single authenticated package, writes only to private Blob storage, and verifies the decrypted bytes. Never commit either PDF, `.env.local`, the OTP secret or credentials.
4. Deploy the new build. Open your privately shared access link. Select one or both, enter an allowed Gmail address and request the verification code. Enter the eight-digit code within ten minutes. Confirm the attachment(s) arrive. Repeat with the other allowed account; an unauthorized address, expired code, incorrect code, replay and old direct PDF URL should not deliver a document.

## Security and operation

- A strict server-side two-address allowlist, server-generated 8-digit OTP, keyed HMAC, ten-minute expiry, five failed attempts, one-time atomic verification and per-account issuance limits (one per minute and at most three per hour).
- The code is bound to the owner email, requested document(s) and random challenge ID. OTP state persists in one bounded private Blob per HMAC-derived owner identity; consistent origin reads and ETag compare-and-swap make issuance, failed-attempt counting and one-time consumption atomic across Vercel instances. A newer issued code revokes the old one. Each email has a matching request reference, and the resend action exposes the server-issued cooldown, including the hourly limit. Only allowlisted recipients can receive the OTP or PDF.
- An SMTP failure after verification consumes the code; request a fresh code rather than allowing replay. The service fails closed if configuration, Blob storage, conditional writes, or SMTP fails.
- Use separate private Blob stores and independent secrets for production and previews, or leave the preview feature disabled. Rotating the secret revokes old OTPs and requires re-provisioning the encrypted PDF package; never delete active OTP state during normal operation. The provider credentials and private PDFs must never enter frontend variables or public git. Use an application password for the Zoho sender, not its primary mailbox password. Do not log secrets or OTPs.
- The old public résumé is removed from the current tree and service-worker precache. It was published previously; older git history, cached deployments and downloaded copies may still contain it. Removing a route does not revoke copied PDFs. Review past deployments and repository history separately if needed; do not rewrite shared history without an explicit maintenance plan.
