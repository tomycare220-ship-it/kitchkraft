# KitchKraft — Razorpay LIVE Payments runbook (Hostinger VPS)

Production host: `/var/www/kitchkraft` · PM2 process: `kitchkraft` · Site: https://kitchkraft.in

## 1. Required environment variables (in `/var/www/kitchkraft/.env`)

The application reads exactly these names (server-side only — **never** in frontend code):

| Variable                    | Purpose                                                     | Example format                                                |
| --------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------- |
| `RAZORPAY_KEY_ID`           | Live Key ID (public by design; sent to Checkout)            | `rzp_live_XXXXXXXXXXXXXX`                                     |
| `RAZORPAY_KEY_SECRET`       | Live Key Secret (never leaves server)                       | `<32-char secret>`                                            |
| `RAZORPAY_WEBHOOK_SECRET`   | Webhook HMAC secret (never leaves server)                   | `whsec_...` or the webhook secret shown in Razorpay Dashboard |
| `PAYMENT_LIVE_MODE_ENABLED` | Explicit LIVE opt-in required by the server-side live guard | `true`                                                        |

Credential precedence (in `src/server/centralPaymentService.ts → resolveRazorpayCredentials`):

1. **Env pair** (`RAZORPAY_KEY_ID` + `RAZORPAY_KEY_SECRET`) — takes precedence.
2. **DB-encrypted credentials** saved via Super Admin → Payments → Razorpay (encrypted with `PAYMENT_SECRET_ENCRYPTION_KEY`).
3. Webhook secret resolves **independently**: env `RAZORPAY_WEBHOOK_SECRET` first, then the DB-stored webhook secret.

> Live mode strictly requires an `rzp_live_` Key ID. A `rzp_test_` key in live mode is rejected
> (`validateRazorpayKeyModeMatch`), so test credentials can never charge real money.

## 2. Option A — one command (copies the verified credentials from the Admin DB to `.env`)

If the live Key ID / Secret / Webhook secret are already saved in **Super Admin → Payments → Razorpay**
(they are on this server), run:

```bash
cd /var/www/kitchkraft
node deploy/sync-razorpay-env-from-db.js
```

It backs up `.env` (`/.env.bak-razorpay-<timestamp>`), writes only the 4 keys above, keeps every
other key untouched, sets `chmod 600`, and prints **no secret values**.

## 3. Option B — set the 4 variables manually

```bash
cd /var/www/kitchkraft
cp -p .env ".env.bak-razorpay-$(date -u +%Y%m%d%H%M%S)"
vi .env   # set the 4 values (quoted, e.g. RAZORPAY_KEY_ID="rzp_live_...")
chmod 600 .env
```

## 4. Restart PM2 with the new `.env` loaded

`pm2 reload kitchkraft --update-env` alone does **not** re-read `.env` unless the variables exist
in the shell. Always export `.env` first (or use `deploy/ecosystem.config.cjs`):

```bash
cd /var/www/kitchkraft
set -a; . ./.env; set +a

# First time on a fresh/reset PM2 list:
pm2 start deploy/ecosystem.config.cjs --update-env --name kitchkraft  # (if not already registered)

# Normal restart:
pm2 reload kitchkraft --update-env || pm2 restart kitchkraft --update-env
pm2 save
```

## 5. Verify after restart

```bash
# 1. gateway is LIVE and the frontend receives the live key
curl -s https://kitchkraft.in/api/payments/public-config | head -c 400
#   → "razorpay": { "enabled": true, "mode": "live", "keyId": "rzp_live_..." }

# 2. PM2 online
pm2 status kitchkraft

# 3. logs (never contain secrets)
pm2 logs kitchkraft --lines 20 | grep -i razorpay
```

## 6. Razorpay Dashboard webhook

- Endpoint URL: `https://kitchkraft.in/api/payments/razorpay/webhook`
- Events: **`payment.captured`**, **`payment.failed`** (also `order.paid`, `qr_code.credited` are handled).
- The webhook **secret** in the Dashboard must equal `RAZORPAY_WEBHOOK_SECRET`.
  > **Known issue found on 2026-12-28:** the DB-stored "webhook secret" was actually the **endpoint URL**
  > (`https://kitchkraft.in/...`), not the Dashboard Secret. The server now flags this in the Super Admin
  > Payments panel and in pm2 logs (`webhook_secret_looks_like_url`). **Action:** open Razorpay Dashboard →
  > Webhooks → your webhook → copy the **Secret** shown there → paste into the Webhook Secret field in
  > Super Admin → Payments → Razorpay (or set `RAZORPAY_WEBHOOK_SECRET=<the secret>` in `.env`), then restart PM2.
- Every webhook is HMAC-SHA256 verified against the raw request body (`x-razorpay-signature`)
  in timing-safe mode; invalid signatures get HTTP 400 and are logged.
- Idempotency: duplicate `x-razorpay-event-id` / duplicate payment ID / already-Paid transaction
  are acknowledged with HTTP 200 and **no** second DB update → no duplicate order confirmation.

## 7. Verification checklist

- [ ] `PM2_ENV` of the running process shows `PAYMENT_LIVE_MODE_ENABLED=true` and the 3 `RAZORPAY_*` vars
      `tr '\0' '\n' < /proc/$(pm2 pid kitchkraft)/environ | grep -E '^(RAZORPAY|PAYMENT_)' | cut -d= -f1`
- [ ] `/api/payments/public-config` → `razorpay.mode === "live"` and `razorpay.keyId` starts with `rzp_live_`
- [ ] `https://kitchkraft.in/api/payments/razorpay/webhook` returns `400` for an unsigned request (signature gate active)
- [ ] A ₹1–₹5 live test order: Checkout opens with the live key, payment succeeds,
      `razorpay-verify` marks the transaction `Paid`, the order becomes Confirmed, and the webhook
      `payment.captured` is recorded as duplicate-ignored (no double credit)
- [ ] Razorpay Dashboard → Webhooks → recent deliveries show HTTP `200`
- [ ] `pm2 logs kitchkraft | grep Razorpay` shows `checkout_order_created`, `checkout_payment_verified`,
      `webhook_received`, `webhook_payment_settled` — and **no** secret values

## 8. Rollback

```bash
cd /var/www/kitchkraft
cp -p .env.bak-razorpay-<timestamp> .env
set -a; . ./.env; set +a
pm2 restart kitchkraft --update-env
```
