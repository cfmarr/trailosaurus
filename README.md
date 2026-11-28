# Trailosaurus

Map-first crowdfunding for trail clubs. Riders, runners and hikers open a trail map, tap a project
(a bridge, a reroute, a section of new trail) and chip in any amount to help close its ring.

Each project has its own ring, each planned trail fills from its projects, and each club has a
yearly goal ring. The platform keeps a fee on each donation (`platformFeeBps` per club, 5% by
default) through Stripe Connect destination charges.

The first pilot is [POTOMBA](https://potomba.org/trails/potawatomi-trail/) at Pinckney Recreation
Area, but every document is scoped by `clubId`.

## Stack

Vite, React, TypeScript, Mantine, MapLibre (OpenFreeMap tiles), and Firebase (Auth, Firestore,
Storage, Functions, Hosting).

## Run locally

Needs Node 22 and Java 21 for the Firebase emulators.

```sh
npm install && npm --prefix functions install
cp .env.example .env.local
npm run emulators        # terminal 1: auth, firestore, functions, storage
npm run seed             # terminal 2: loads POTOMBA trails, projects and news
npm run dev              # http://localhost:5173
```

Donations use fake payments in the emulators (`PAYMENTS_MODE=fake` in
`functions/.env.demo-trailosaurus`). Managers sign in at `/sign-in`; the seeded demo manager is
`manager@potomba.test` / `trailosaurus`. The seeded trail user (points and Swag bag) is `rider@potomba.test` / `trailosaurus`;
the emulator also shows an "Open the link (demo)" button for email-link sign-in.

## Production payments

Set `PAYMENTS_MODE=stripe` and `APP_URL`, add the `STRIPE_SECRET_KEY` and
`STRIPE_WEBHOOK_SECRET` secrets, and point a Stripe webhook for `checkout.session.completed` and
`checkout.session.async_payment_succeeded` (delayed payment methods settle later) at
`/stripe/webhook`. Club managers connect a Stripe Express account from **Admin > Money**. Email-link sign-in for trail users needs
the app's domain under Firebase Auth's authorized domains.

## Checks

```sh
npm run lint && npm run typecheck && npm test && npm run build
```

Trail geometry in `scripts/osm-trails.json` is © OpenStreetMap contributors (ODbL). The Pinckney
Flow Line and the dollar amounts in the seed are sample data.
