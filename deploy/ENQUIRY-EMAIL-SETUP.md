# KitchKraft — Send Enquiry email delivery setup (production)

## Status of the live site (verified against https://kitchkraft.in/api/inquiries/email-status)

At the time of this release the production API reported:

- `configured: true`, `host: smtp.titan.email`, `port: 587`, `secure: false`, `login = info@kitchkraft.in`
- **`lastDelivery.status: "failed"` with `535 5.7.8 authentication failed`**
- `SMTP_FROM = kitchkraftindustries@gmail.com` while `SMTP_USER = info@kitchkraft.in` (sender ≠ login)
- `SMTP_PASS` is still the sample value `ABcd@#12` (8 chars) from `.env.example`

### Root cause (confirmed directly on the VPS + the live API on 2027-01-01)

1. **The live `.env` contains the sample password from `.env.example`** — `SMTP_PASS` is 8 characters
   and equals `ABcd@#12`, the value that was committed in the template (it is not a real mailbox
   password). A live `nodemailer.verify()` on the VPS returns **`535 5.7.8 authentication failed`**
   on both port 587 and 465. That is why every enquiry email fails while the lead still saves.
2. **Sender/login mismatch**: `SMTP_FROM` is `kitchkraftindustries@gmail.com` while the login is
   `info@kitchkraft.in`. Titan rejects a sender that is not the authenticated mailbox.
   **Code fix (this release):** `resolveSmtpFromAddress()` now pins the From address to the
   `SMTP_USER` mailbox whenever `SMTP_FROM` points at a different address, so this class of failure
   is neutralised even before the operator edits `.env`.

**The only remaining blocker is the real mailbox password for `info@kitchkraft.in`** — it is a
secret that only you can supply (never committed). Everything else (code, validation, template,
retry, logging, UI feedback) is fixed by this release.

### Additional SMTP hardening shipped in this release

- **Gmail App Password handling**: Google displays App Passwords as `abcd efgh ijkl mnop`; pasted
  with spaces they fail AUTH. `resolveSmtpConfig()` now strips spaces from `SMTP_PASS` for
  `smtp.gmail.com` hosts and `getSmtpDiagnostics()` warns when a Gmail host uses a password that
  is not 16 characters.
- **TLS enforcement**: STARTTLS is negotiated (`requireTLS` for non-secure ports unless
  `SMTP_ALLOW_NO_AUTH=true` for local dev relays) with TLS 1.2 minimum, and IPv4 is preferred for
  Gmail (avoids IPv6 connect timeouts on hosts without an IPv6 route).
- **Retry policy**: transient SMTP failures retry 3× in-process (0.5s, 1.5s back-off) plus the
  existing background retry (1 min, 5 min). Auth/config/recipient errors are never retried.
- **Duplicate-email prevention**: the admin Retry endpoint now returns the existing receipt
  (`alreadySent: true`) if the log row is already `sent` instead of sending a second copy;
  background retries and manual retries still share the same log row (attempts increment in place).
- **Customer confirmation tracking**: the customer confirmation copy's outcome is persisted on
  the same log row (`customerConfirmationStatus`, `customerConfirmationErrorCode`) and surfaced
  in the public email-status probe, the admin delivery log table, and the customer message.
- **Secret-safe logging**: `sanitizeSmtpErrorText()` redacts raw, space-stripped and grouped
  forms of the password from all error logs, stored log errors, and API error payloads.

> Note: the previously committed sample password in `.env.example` has been removed from the template
> (if that value was ever a real password on any account, rotate it).

## What this release fixed (code-side)

- **Customer confirmation email**: after the admin notification is accepted, the customer now also
  receives a branded confirmation email (subject `Thank you for your enquiry — KitchKraft Industries`,
  containing the exact text _“Thank you for contacting Kitchkraft. Our team will get back to you
  shortly.”_ plus their enquiry ID, product, quantity and message). Its outcome is tracked separately
  as `emailNotification.customerConfirmation` so a customer-side bounce never masks admin delivery.
  (Both emails are only sent once the SMTP login actually works.)
- **Sender/login consistency check**: `getSmtpDiagnostics()` + `/api/inquiries/email-status` now
  expose non-secret `senderAddress`, `loginAddress`, `fromMatchesUser` and `configWarnings` so a
  sender mismatch or a placeholder-looking password is visible immediately — without ever printing
  `SMTP_PASS`. `scripts/verify-enquiry-smtp.mjs` prints the same warnings before testing.
- **Secret-safe failure logging**: on a failed send the server logs the error code, `host:port`, the
  relay response and any config warnings (never the password), e.g.
  `[InquiryEmail] Delivery failed for lead … | code=smtp_auth_failed | host=smtp.titan.email:587 | …`.
- **Automatic retry** is bounded for transient network failures (1 min then 5 min) and updates
  the same persisted delivery log. Sales-desk notifications and customer confirmations have
  separate delivery states and attempt counts; a customer-copy retry never resends a sales
  notification already accepted by the provider. Failed transient deliveries are recovered
  after a server restart. Authentication/configuration errors (`smtp_auth_failed`,
  `smtp_not_configured`) are not retried automatically and require an operator to fix the
  credentials.
- **Gmail App Passwords** pasted with Google's display spaces are normalized server-side before
  authentication. `SMTP_FROM` should still match the authenticated Gmail mailbox.
- **`KITCHKRAFT_ENQUIRY_TO` / `KITCHKRAFT_ENQUIRY_FROM`** env vars are supported (`TO` overrides the
  Super Admin recipient; `FROM` is used if `SMTP_FROM` is unset).
- **`scripts/verify-smtp-live.sh`** — one-command live diagnosis + verification on the VPS (masked
  env summary, 587/465 login test, email-status probe, last delivery logs, PM2 error lines).

- **Subject** is now `New Product Enquiry – Kitchkraft` (product-specific enquiries append
  ` – <Product Name>`), per the brand spec. Previously: `NEW WEBSITE INQUIRY – KITCHKRAFT – <name>`.
- **Quantity** is now a first-class field: captured on the Product Enquiry modal and the
  Contact form, validated server-side (`normalizeQuantity`), stored on the CRM lead, and shown
  in the email table as a `Quantity` row.
- **Honeypot spam protection** on every public enquiry form (`website` hidden field) and
  enforced server-side — a filled honeypot returns `400 { spam: true }` with no lead and no email.
- **Input sanitization**: control characters / NUL stripped on all free-text fields; HTML is
  escaped at render time in the email template (already present) so no XSS via email.
- **One shared email dispatcher** (`dispatchInquiryNotificationEmail`) now used by
  `/api/inquiries` **and** by the two other enquiry endpoints that previously never emailed at
  all: `/api/ice-cream-plant/inquiry` and `/api/planner/quotation`.
- **Customer feedback**: every form shows `"Thank you for contacting Kitchkraft. Our team will
get back to you shortly."` on success, resets the form, prevents double-submit, shows a
  loading state, and on failure shows an error **without resetting** the entered data.
- **Industrial Machinery quote form** no longer fakes the customer email as
  `enquiry@kitchkraft.in` — a real, validated email is now required.
- **Custom Projects blueprint form** no longer shows a success screen when the request fails.
- **`.env.example`** no longer contains a hardcoded `SMTP_PASS` (it was a real-looking password
  in a tracked template file — rotate that mailbox password) and now documents the
  `KITCHKRAFT_ENQUIRY_TO` / `KITCHKRAFT_ENQUIRY_FROM` variables.
- **Env support**: `KITCHKRAFT_ENQUIRY_TO` overrides the recipient (highest priority, above
  the Super Admin setting); `KITCHKRAFT_ENQUIRY_FROM` is used if `SMTP_FROM` is unset.

## 1) Fix the SMTP credentials in the server `.env` (never in frontend code)

SSH to the VPS and edit `/var/www/kitchkraft/.env` (git-ignored, never overwritten by
`deploy/deploy.sh`). You need to fix **both** the auth failure and the sender mismatch.

### Fix the Titan mailbox password (the actual blocker)

1. Log in to **Hostinger hPanel → Emails → info@kitchkraft.in** (Titan webmail).
2. Reset/confirm the mailbox password (or create it if it does not exist). Copy it exactly.
3. On the VPS run the setup helper — it backs up `.env`, writes only the SMTP keys, sets
   `SMTP_FROM` to the Titan mailbox address (fixing the sender mismatch), verifies the login and
   sends a real test email:

   ```bash
   cd /var/www/kitchkraft
   SMTP_PROVIDER=titan SMTP_USER="info@kitchkraft.in" SMTP_PASS="<the real Titan password>" \
     sudo bash scripts/setup-production-smtp.sh
   ```

   (If the password contains `#`, the helper writes it single-quoted so dotenv does not treat it
   as a comment.)

4. Or do it by hand in `/var/www/kitchkraft/.env`:

   ```bash
   SMTP_HOST="smtp.titan.email"
   SMTP_PORT="587"
   SMTP_SECURE="false"
   SMTP_USER="info@kitchkraft.in"
   SMTP_PASS='<the real Titan password>'      # single-quote if it contains # or special chars
   SMTP_FROM="KitchKraft Industries <info@kitchkraft.in>"   # MUST be the same mailbox as SMTP_USER
   KITCHKRAFT_ENQUIRY_TO="kitchkraftindustries@gmail.com"
   KITCHKRAFT_ENQUIRY_FROM="KitchKraft Industries <info@kitchkraft.in>"
   ```

   Then run `sudo bash scripts/verify-smtp-live.sh` on the VPS to confirm the login now succeeds
   (`✅ smtp.titan.email:587 — AUTH OK`) and reload PM2 (`pm2 reload kitchkraft --update-env`).

### Alternative — Gmail SMTP (if you prefer the Gmail business inbox as the sender)

```bash
SMTP_HOST="smtp.gmail.com"
SMTP_PORT="587"
SMTP_SECURE="false"
SMTP_USER="kitchkraftindustries@gmail.com"
SMTP_PASS="<16-character Google App Password>"
SMTP_FROM="KitchKraft Industries <kitchkraftindustries@gmail.com>"
KITCHKRAFT_ENQUIRY_TO="kitchkraftindustries@gmail.com"
```

> **Gmail App Password (not the account password):**
> Google Account → Security → 2-Step Verification → App passwords → create
> "KitchKraft Website" → copy the 16-character code into `SMTP_PASS`.

Alternative relay (Resend / Brevo / SendGrid / Zoho) — same variables with that provider's
host, port and credentials.

> Use the helper to write the SMTP keys into `.env` in one non-destructive step (backs up
> `.env`, touches only `SMTP_*`, verifies the login and sends a real test mail):
>
> ```bash
> cd /var/www/kitchkraft
> SMTP_PROVIDER=titan SMTP_USER="sales@kitchkraft.in" SMTP_PASS="<current password>" \
>   sudo bash scripts/setup-production-smtp.sh
> ```

## 2) Reload the process so PM2 picks up the new env

```bash
cd /var/www/kitchkraft
pm2 reload deploy/ecosystem.config.cjs --update-env   # or: pm2 restart kitchkraft --update-env
pm2 save
```

## 3) Verify

```bash
# a) Is SMTP visible to the running process? (public, non-sensitive — never shows the password)
curl -s http://127.0.0.1:3000/api/inquiries/email-status
# → {"configured":true,...,"recipientEmail":"kitchkraftindustries@gmail.com",
#    "lastDelivery":{"status":"sent", ...}}

# b) Send a real test email to the enquiry mailbox (exit 0 = provider accepted)
cd /var/www/kitchkraft
set -a; . ./.env; set +a
node scripts/verify-enquiry-smtp.mjs
# → "SMTP connection + auth verified ✅" and "Accepted by SMTP provider"
```

Then submit a real enquiry from https://kitchkraft.in → Contact Us, and confirm:

- the response JSON has `emailNotification.status: "sent"`,
- the mail arrives in **kitchkraftindustries@gmail.com** (check Spam too),
- **Super Admin → Website Management → Contact Us → Inquiry Email Settings**
  shows the delivery log with status `Sent` (and a Retry button for any failed one).

## Notes

- The enquiry recipient is `KITCHKRAFT_ENQUIRY_TO` if set, else the Super Admin setting,
  defaulting to `kitchkraftindustries@gmail.com`. A blank/mis-set value never breaks delivery.
- Every enquiry is validated on both the browser and the server; identical re-submissions
  within 2 minutes are blocked (409 duplicate) — this is the duplicate-submission guard.
- Rate limiting on the public enquiry endpoints: 40 requests / 15 min per IP (in-memory
  sliding window in `src/server/main.ts`).
- SMTP credentials are read **only** from server environment variables; nothing is sent to
  or readable from the browser.
- Automated checks in the repo: `enquiry_e2e_smtp.cjs` (success path against a local capture
  SMTP — 21 checks) and `enquiry_e2e_unconfigured.cjs` (failure path — 11 checks). These run
  the real server with a temporary data dir; they never touch production data.
