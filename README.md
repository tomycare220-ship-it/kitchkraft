<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/d6a8b2bc-0283-40c8-b6bc-71c80efd53d6

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

For the local-only **Fill Demo** button, set `VITE_CUSTOMER_DEMO_EMAIL` and
`VITE_CUSTOMER_DEMO_PASSWORD` in an untracked `.env.local` file, using a disposable
customer test account. The button is compiled out of production builds.

## Firebase Authentication

The browser uses the public Firebase web-app configuration in `firebase-applet-config.json`. Do not put Firebase Admin service-account keys or other private credentials in that file or anywhere under `src/`. The server initializes Firebase Admin with its server-side application credentials.

In Firebase Console, open **Authentication → Sign-in method** and enable Google. Google sign-up and sign-in both use the same provider flow. The customer email/password accounts remain in the existing server-side account store so current accounts and employee/admin authentication are preserved.

For Google sign-in to work, open **Authentication → Settings → Authorized domains** and add:

- `localhost` for local development (the port is not included).
- `kitchkraft.in` for production (no protocol, path, or port). Add `www.kitchkraft.in` too only if the website is served from that hostname.

Keep the Firebase project's `authDomain` from its web-app configuration; adding a website hostname to Authorized domains is a separate Firebase Console setting.

Customer password-reset codes are delivered by the server. Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM` in the server environment. A reset request will report an email delivery/configuration problem rather than claiming that a code was sent.

# kitchkraft
# kitchkraft
