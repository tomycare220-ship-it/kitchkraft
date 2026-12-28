# KitchKraft — Send Enquiry email delivery setup (production)

## Why enquiries were not being emailed

The website saved every enquiry to the CRM database, but the email step always
returned `status: "failed"`.

Root cause on the VPS: **the server process had no SMTP configuration at all**.
`src/server/emailService.ts` only sends mail when `SMTP_HOST`, `SMTP_USER` and
`SMTP_PASS` are present in the server environment — and the production `.env`
contained no `SMTP_*` variables, so every send was short-circuited with
`SMTP is not configured`.

Nothing was lost: the enquiry is still stored as a CRM lead. The fix is entirely
server-side configuration + the hardened code in this release.

## 1) Add SMTP credentials to the server `.env` (never to frontend code)

SSH to the VPS and edit `/var/www/kitchkraft/.env` (it is git-ignored and is
never overwritten by `deploy/deploy.sh`):

```bash
# Gmail SMTP for the KitchKraft sales desk
SMTP_HOST="smtp.gmail.com"
SMTP_PORT="465"
SMTP_SECURE="true"
SMTP_USER="kitchkraftindustries@gmail.com"
SMTP_PASS="<16-character Google App Password>"
SMTP_FROM="KitchKraft Industries <kitchkraftindustries@gmail.com>"
```

> **Gmail App Password (not the account password):**
> Google Account → Security → 2-Step Verification → App passwords → create
> "KitchKraft Website" → copy the 16-character code into `SMTP_PASS`.
> (Google no longer accepts your normal account password for SMTP.)

Alternative relay (Resend / Brevo / SendGrid / Zoho) — same 5 variables with that
provider's host, port and credentials.

## 2) Reload the process so PM2 picks up the new env

`deploy/ecosystem.config.cjs` already loads `APP_DIR/.env` into the PM2 process
(this is the same fix that makes `GEMINI_API_KEY` available):

```bash
cd /var/www/kitchkraft
pm2 reload deploy/ecosystem.config.cjs --update-env   # or: pm2 restart kitchkraft --update-env
pm2 save
```

## 3) Verify

```bash
# a) Is SMTP visible to the running process? (public, non-sensitive)
curl -s http://127.0.0.1:3000/api/inquiries/email-status
# → {"configured":true,"provider":"SMTP","host":"smtp.gmail.com",...}

# b) Send a real test email to the enquiry mailbox
node scripts/verify-enquiry-smtp.mjs
# → "SMTP connection + auth verified ✅" and "Accepted by SMTP provider"
```

Then submit a real enquiry from https://kitchkraft.in → Contact Us, and confirm:
- the response JSON has `emailNotification.status: "sent"`,
- the mail arrives in **kitchkraftindustries@gmail.com** (check Spam too),
- **Super Admin → Website Management → Contact Us → Inquiry Email Settings**
  shows the delivery log with status `Sent` (and a Retry button for any failed one).

## Notes

- The enquiry recipient is the Super Admin setting, defaulting to
  `kitchkraftindustries@gmail.com`. The API falls back to that address if the
  setting is blank, so enquiries never silently go to the wrong inbox.
- Every enquiry is validated on both the browser and the server; identical
  re-submissions within 2 minutes are blocked (double-click / retry protection).
- SMTP credentials are read **only** from server environment variables; nothing
  is sent to or readable from the browser.
