# Security Summary

A full technical and security audit was performed across the KitchKraft Industries Pvt. Ltd. application (Express API, authentication and session layer, role-based access control, file upload handlers, payment workflows, Firestore security rules, and React frontend). All verified vulnerabilities and critical runtime defects were fixed without altering the website design, navigation, or existing production records.

### High-Impact Security Fixes Applied

1. **Closed Passwordless Customer Login & Account Takeover (`src/server/db.ts`, `src/server/main.ts`, `src/components/common/AuthModal.tsx`)**
   - **Risk:** `POST /api/auth/login` previously skipped password verification whenever the password field was omitted or empty, bypassed password checks for the seeded demo account, silently auto-created new accounts on login for unknown identifiers, and stored customer passwords using unsalted static-salt SHA-256.
   - **Fix:** Customer login now strictly requires a non-empty password for every account, verifies credentials in constant time, transparently upgrades legacy customer password hashes to per-user salted `scrypt`, stops silent account creation during login, and requires passwords of at least 6 characters on new registrations and password updates.

2. **Locked Down Unauthenticated Payment-Proof Submission (`src/server/main.ts`, `src/server/db.ts`)**
   - **Risk:** `POST /api/orders/:id/payment-proof` accepted unauthenticated requests from any visitor, allowing anyone with an order ID to overwrite payment proof details or inject unsafe screenshot URLs.
   - **Fix:** Protected the route with authentication (`requireAuthenticatedUser`), enforced strict order ownership (`verifyCustomerEntityAccess`), validated `screenshotUrl` against safe image/upload URL schemes (blocking `javascript:` and HTML payloads), and prevented modifying orders already marked `Approved`, `Refunded`, `Cancelled`, or `Delivered`.

3. **Fixed Cross-Role Access Control Bypass on Payment Endpoints (`src/server/main.ts`, `src/server/centralPaymentService.ts`)**
   - **Risk:** `verifyCustomerEntityAccess()` previously allowed any non-customer session (including low-privilege factory/site `staff` sessions) to submit or initiate payments on customer orders, invoices, and quotations. Additionally, `GET /api/payments/razorpay-qr/:qrCodeId/status` did not verify transaction ownership, and payment routes passed `session.id` (undefined) instead of `session.userId`.
   - **Fix:** Restricted non-customer entity access strictly to authorized employees holding the relevant ERP permission (`orders.manage`, `invoices.manage`, `quotations.manage`, or `payments.verify`), enforced owner/employee verification on dynamic QR status queries, and corrected `session.userId` across all customer payment endpoints.

4. **Protected Private Staff Upload Documents & Tightened Upload Validation (`src/server/main.ts`)**
   - **Risk:** `GET /api/uploads/staff/:filename` served uploaded staff documents (including PDFs/ID proofs) without checking authentication, and `POST /api/uploads/staff-media` did not whitelist the `kind` filename prefix or check magic bytes for PNG/JPEG/WEBP images.
   - **Fix:** Restricted non-photo staff files and PDFs to authenticated employee/staff sessions with `Cache-Control: private, no-store`, whitelisted `kind` (`photo` vs `document`), and enforced file-header magic-byte checks for PNG, JPEG, WEBP, and PDF uploads.

5. **Added Global HTTP Security Headers, Rate Limiting, Session Pruning & Reset-Code Lockout (`src/server/main.ts`, `src/server/db.ts`)**
   - Disabled the `X-Powered-By` response header and added global `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and `Cache-Control: no-store, private` on authentication, profile, admin, and payment API routes.
   - Added per-IP sliding-window rate limiting on login, registration, password reset, staff login, inquiry, and quotation endpoints.
   - Hardened `completeEmployeePasswordReset()` with constant-time code comparison and a 5-attempt lockout that invalidates the reset code after repeated wrong guesses.
   - Added automatic expiration pruning for sessions on login and enforced session expiration across all roles.

6. **Fixed Critical Runtime, Accounting & TypeScript Contract Defects (129 Type Errors Reduced to 0)**
   - Fixed a runtime crash in `POST /api/ai/assistant-chat` where `db.getWebsiteSettings()` did not exist (`db.getSettings()`).
   - Fixed accounting ledger receipt posting in `src/server/db.ts` (`recordAccountingReceipt`) so verified central payments populate `type`, `referenceType`, `paymentMode`, and `utrOrRef` accurately in the Accountant's Payment Ledger.
   - Fixed broken field mappings across `CustomerPortalView.tsx`, `DocumentSheetRenderer.tsx`, `QuotationBuilderModal.tsx`, `QuotationPrintModal.tsx`, and `App.tsx` (`PaymentView` & `DocumentPaymentModal` props) so customer payment summaries, quotation advance calculations, refund histories, and PDF outputs display live figures instead of `0` or crashing.
   - Cleaned up broken Super Admin avatar 404 references and added a safe static fallback for the legacy hero image path.

### Residual Items Requiring External Access
- Live production DNS/TLS/hosting configuration for `https://www.kitchkraft.in`, live Razorpay production credentials, and live SMTP credentials are outside this local workspace and were not directly tested.
- Transitive advisories in third-party Firebase/ESLint packages in `bun.lock` (`@grpc/grpc-js`, `esbuild`, `minimatch`, `cross-spawn`, `websocket-driver`) are dev/SDK transitive dependencies; monitor upstream package releases for safe major-version updates.

---

## PoC Verification

All security fixes and runtime repairs were verified against a live local server instance (`http://127.0.0.1:3097`) and a compiled production server (`http://127.0.0.1:3098`) with headless Chromium:

1. **Security Headers Verification:** Confirmed `GET /api/settings` omits `X-Powered-By` and returns `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`; confirmed `/api/auth/*` returns `Cache-Control: no-store, private`.
2. **Customer Login & Registration Hardening:** Confirmed `POST /api/auth/login` rejects missing passwords (`400`), rejects wrong passwords (`401`), refuses to auto-create unknown accounts (`401`), accepts valid credentials (`200`), and confirmed `POST /api/auth/register` rejects passwords shorter than 6 characters (`400`).
3. **Payment-Proof & Private File Protection:** Confirmed unauthenticated `POST /api/orders/ord-101/payment-proof` returns `401`, unsafe `javascript:` `screenshotUrl` values return `400`, unauthenticated `GET /api/uploads/staff/staff-document-123.pdf` returns `401`, and path traversal attempts on `/api/uploads/products/` are blocked (`400`/`404`).
4. **Role-Based Access Control (All 4 Roles) & Logout Revocation:** Verified Super Admin, Sales Manager, Accountant, and Customer logins, `/api/auth/me`, and `/api/profile/me` (`200`), verified cross-role access denials (`403` for Customer/Sales/Accountant on `/api/admin/employees`, `403` for Sales Manager on `/api/payments/verification-queue`, `403` for Accountant/Sales Manager on `DELETE /api/products/:id`), and verified `POST /api/auth/logout` immediately revokes the Bearer token (`401` on subsequent `/api/auth/me`).
5. **Password Reset Isolation & Lockout:** Confirmed `POST /api/auth/admin-forgot-password` does not leak any reset code in its HTTP response and confirmed 5 incorrect attempts on `POST /api/auth/admin-reset-password` lock and invalidate the reset token.
6. **AI Assistant & Payment History Runtime Verification:** Confirmed `GET /api/payments/customer/history` returns `200` with `transactions` and `refunds`, and `POST /api/ai/assistant-chat` returns `200` without crashing.
7. **Build, TypeScript Lint, Unit Tests & Browser Check:** Confirmed `npm run build` (`compile_applet`) succeeded, `tsc --noEmit` (`lint_applet`) passed with 0 errors (down from 129), all `src/utils/*.test.ts` suites passed, and headless Chromium checks at `1440x900` and `390x844` reported 0 console errors and 0px horizontal overflow.
