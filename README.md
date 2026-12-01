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

## Deploying

GitHub Actions use two Firebase projects:

| When | Where | Workflow |
| --- | --- | --- |
| Every PR | A 7-day preview link on **staging**, posted on the PR | `ci.yml` |
| Merge to `main` | Staging: site, rules, storage and functions | `ci.yml` |
| Actions tab → **Release to production** → Run workflow | Production | `release.yml` |
| Actions tab → **Reset staging demo data** → Run workflow | Loads the POTOMBA sample club on staging | `seed-staging.yml` |

Preview links share staging's database and functions, so new rules and functions reach a
preview only after the PR merges and deploys to staging.

Until staging has both Stripe keys it runs as a demo: payments are fake (no card is charged) and
the sign-in pages show **Demo manager** and **Demo trail user** buttons, backed by the
password accounts that the reset workflow creates. Email/Password sign-in must be enabled in
Firebase Auth. Anyone with the staging link can use them, and the reset workflow restores the
data. After adding both Stripe keys, run the reset once more to remove the demo accounts.
Deploys are skipped until an environment is set up.

### One-time setup (per project: `trailosaurus-staging`, then production)

1. **Firebase console**: create the project on the Blaze plan. Its ID must contain
   `staging` for the staging one, since the seed refuses other projects.
2. **Build → Authentication**: enable Google and Email link. Under Settings → Authorized
   domains, add any custom domain, plus preview-link domains if you want sign-in there.
3. **Build → Firestore Database** and **Build → Storage**: create both, in `us-central1`
   (nam5 is fine).
   Storage rules check Firestore for managers, and CI can't grant that access itself. Open
   Google Cloud Shell (works in Safari) and run this once, with your project's number from
   Project settings:
   `gcloud projects add-iam-policy-binding <project-id> --member=serviceAccount:service-<project-number>@gcp-sa-firebasestorage.iam.gserviceaccount.com --role=roles/firebaserules.firestoreServiceAgent`
4. **Project settings → General**: add a Web app and copy its config.
5. **Project settings → Service accounts**: generate a private key. In Google Cloud IAM,
   give that account *Editor*, *Cloud Functions Admin*, *Cloud Run Admin* and *Secret Manager
   Admin*. Editor alone can't make the functions publicly callable or let them read the Stripe
   secrets.
6. **GitHub → Settings → Environments**: create `staging` and `production`. For
   `production`, add yourself as a required reviewer so releases wait for approval.
   - **Secrets:**
     - `FIREBASE_SERVICE_ACCOUNT`: the key JSON.
     - `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`: test keys on staging, live keys on
       production. Optional; payments stay off until they are set.
   - **Variables:**
     - `FIREBASE_PROJECT_ID`.
     - The web config: `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`,
       `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`,
       `VITE_FIREBASE_APP_ID`.
     - Optional: `APP_URL` (default `https://<project>.web.app`, set
       `https://trailosaurus.com` on production) and `VITE_CLUB_ID` (default `potomba`).
7. **Stripe** (Developers → Webhooks): send `checkout.session.completed` and
   `checkout.session.async_payment_succeeded` to `<APP_URL>/stripe/webhook`. Club managers
   connect a Stripe Express account from **Admin > Money**.
8. **Production domain**: in Firebase Hosting → Add custom domain, add `trailosaurus.com`,
   update its DNS records, and turn off GitHub Pages for this repo.

## Checks

```sh
npm run lint && npm run typecheck && npm test && npm run build
```

Trail geometry in `scripts/osm-trails.json` is © OpenStreetMap contributors (ODbL). The Pinckney
Flow Line and the dollar amounts in the seed are sample data.
