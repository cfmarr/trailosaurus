import { initializeApp } from 'firebase-admin/app'
import { FieldValue, getFirestore, type DocumentSnapshot, type Transaction } from 'firebase-admin/firestore'
import { HttpsError, onCall, onRequest } from 'firebase-functions/https'
import { defineSecret, defineString } from 'firebase-functions/params'
import Stripe from 'stripe'

initializeApp()
const db = getFirestore()

/** "fake" records donations instantly with no payment; "stripe" uses Stripe Checkout + Connect. */
const paymentsMode = defineString('PAYMENTS_MODE', { default: 'fake' })
/** Public origin of the web app, used for Stripe redirect URLs. */
const appUrl = defineString('APP_URL', { default: 'http://localhost:5173' })
const stripeSecretKey = defineSecret('STRIPE_SECRET_KEY')
const stripeWebhookSecret = defineSecret('STRIPE_WEBHOOK_SECRET')

const MIN_DONATION_CENTS = 100
const MAX_DONATION_CENTS = 1_000_000
const DEFAULT_FEE_BPS = 500

interface DonationInput {
  clubId: string
  projectId: string
  amountCents: number
  donorName: string
  donorEmail: string
  message: string
}

function stripeClient(): Stripe {
  const key = stripeSecretKey.value()
  if (!key) throw new HttpsError('failed-precondition', 'Stripe is not configured.')
  return new Stripe(key)
}

function cleanText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

function parseDonationInput(data: unknown): DonationInput {
  const d = (data ?? {}) as Record<string, unknown>
  const amountCents = d.amountCents
  if (
    typeof amountCents !== 'number' ||
    !Number.isInteger(amountCents) ||
    amountCents < MIN_DONATION_CENTS ||
    amountCents > MAX_DONATION_CENTS
  ) {
    throw new HttpsError('invalid-argument', 'Donations must be between $1 and $10,000.')
  }
  const clubId = cleanText(d.clubId, 100)
  const projectId = cleanText(d.projectId, 100)
  if (!clubId || !projectId) throw new HttpsError('invalid-argument', 'Missing project.')
  const donorEmail = cleanText(d.donorEmail, 200)
  if (donorEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(donorEmail)) {
    throw new HttpsError('invalid-argument', 'That email address does not look right.')
  }
  return {
    clubId,
    projectId,
    amountCents,
    donorName: cleanText(d.donorName, 80),
    donorEmail,
    message: cleanText(d.message, 280),
  }
}

function feeFor(amountCents: number, club: DocumentSnapshot): number {
  const feeBps = club.get('platformFeeBps')
  return Math.round((amountCents * (typeof feeBps === 'number' ? feeBps : DEFAULT_FEE_BPS)) / 10_000)
}

/**
 * Records a donation and bumps the project, trail and club rings. Idempotent on
 * donationId so Stripe webhook retries never double count.
 */
async function recordDonation(
  donationId: string,
  input: DonationInput,
  mode: 'fake' | 'stripe',
  feeCents?: number,
): Promise<{ ringClosed: boolean }> {
  const clubRef = db.doc(`clubs/${input.clubId}`)
  const projectRef = clubRef.collection('projects').doc(input.projectId)
  const donationRef = clubRef.collection('donations').doc(donationId)
  return db.runTransaction(async (tx: Transaction) => {
    const [club, project, existing] = await Promise.all([
      tx.get(clubRef),
      tx.get(projectRef),
      tx.get(donationRef),
    ])
    if (existing.exists) return { ringClosed: false }
    if (!club.exists) throw new HttpsError('not-found', 'Club not found.')
    // A paid Stripe gift is always recorded, even if the project was deleted mid-checkout.
    if (!project.exists && mode !== 'stripe') throw new HttpsError('not-found', 'Project not found.')
    const costCents = (project.get('costCents') as number) ?? 0
    const raisedBefore = (project.get('raisedCents') as number) ?? 0
    const raisedAfter = raisedBefore + input.amountCents
    const ringClosed = raisedBefore < costCents && raisedAfter >= costCents
    const now = Date.now()
    tx.set(donationRef, {
      ...input,
      feeCents: feeCents ?? feeFor(input.amountCents, club),
      mode,
      createdAt: now,
    })
    if (project.exists) {
      tx.update(projectRef, {
        raisedCents: FieldValue.increment(input.amountCents),
        donorCount: FieldValue.increment(1),
        ...(ringClosed && project.get('status') === 'funding' ? { status: 'funded' } : {}),
      })
    }
    tx.update(clubRef, {
      [`raisedByYear.${new Date(now).getFullYear()}`]: FieldValue.increment(input.amountCents),
    })
    return { ringClosed }
  })
}

/**
 * Starts a donation. In fake mode it is recorded immediately; in Stripe mode the
 * caller is sent to Stripe Checkout and the webhook records it once paid.
 */
export const startDonation = onCall({ secrets: [stripeSecretKey] }, async (request) => {
  const input = parseDonationInput(request.data)
  const clubRef = db.doc(`clubs/${input.clubId}`)
  const [club, project] = await Promise.all([
    clubRef.get(),
    clubRef.collection('projects').doc(input.projectId).get(),
  ])
  if (!club.exists || !project.exists) throw new HttpsError('not-found', 'Project not found.')
  const raised = (project.get('raisedCents') as number) ?? 0
  if (project.get('status') !== 'funding' || raised >= ((project.get('costCents') as number) ?? 0)) {
    throw new HttpsError('failed-precondition', 'This ring is already closed. Thank you!')
  }

  if (paymentsMode.value() !== 'stripe') {
    if (process.env.FUNCTIONS_EMULATOR !== 'true') {
      throw new HttpsError('failed-precondition', 'Donations are not enabled yet.')
    }
    const donationRef = clubRef.collection('donations').doc()
    const { ringClosed } = await recordDonation(donationRef.id, input, 'fake')
    return { mode: 'fake' as const, ringClosed }
  }

  const accountId = club.get('stripeAccountId') as string | null
  if (!accountId || !club.get('stripeChargesEnabled')) {
    throw new HttpsError('failed-precondition', 'This club is not accepting donations yet.')
  }
  const feeCents = feeFor(input.amountCents, club)
  const returnUrl = `${appUrl.value()}/projects/${encodeURIComponent(input.projectId)}`
  const session = await stripeClient().checkout.sessions.create({
    mode: 'payment',
    submit_type: 'donate',
    customer_email: input.donorEmail || undefined,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: 'usd',
          unit_amount: input.amountCents,
          product_data: {
            name: `${project.get('title') as string}`,
            description: `Donation to ${club.get('name') as string}`,
          },
        },
      },
    ],
    payment_intent_data: {
      application_fee_amount: feeCents,
      transfer_data: { destination: accountId },
    },
    metadata: {
      clubId: input.clubId,
      projectId: input.projectId,
      donorName: input.donorName,
      message: input.message,
      feeCents: String(feeCents),
    },
    success_url: `${returnUrl}?donated={CHECKOUT_SESSION_ID}`,
    cancel_url: returnUrl,
  })
  return { mode: 'stripe' as const, url: session.url }
})

export const stripeWebhook = onRequest(
  { secrets: [stripeSecretKey, stripeWebhookSecret] },
  async (req, res) => {
    let event: Stripe.Event
    try {
      event = stripeClient().webhooks.constructEvent(
        req.rawBody,
        req.headers['stripe-signature'] as string,
        stripeWebhookSecret.value(),
      )
    } catch {
      res.status(400).send('Invalid signature')
      return
    }
    // Delayed payment methods complete unpaid and settle later with async_payment_succeeded.
    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      const session = event.data.object
      const meta = session.metadata ?? {}
      if (session.payment_status === 'paid' && meta.clubId && meta.projectId) {
        await recordDonation(
          session.id,
          {
            clubId: meta.clubId,
            projectId: meta.projectId,
            amountCents: session.amount_total ?? 0,
            donorName: meta.donorName ?? '',
            donorEmail: session.customer_details?.email ?? '',
            message: meta.message ?? '',
          },
          'stripe',
          meta.feeCents ? Number(meta.feeCents) : undefined,
        )
      }
    }
    res.json({ received: true })
  },
)

async function requireManager(clubId: string, email: string | undefined, verified: unknown) {
  const club = await db.doc(`clubs/${clubId}`).get()
  const manager = email ? await club.ref.collection('managers').doc(email).get() : null
  if (!club.exists || verified !== true || !manager?.exists) {
    throw new HttpsError('permission-denied', 'Only club managers can do that.')
  }
  return club
}

/** Creates (or resumes) the club's Stripe Express onboarding so donations pay out to the club. */
export const connectStripe = onCall({ secrets: [stripeSecretKey] }, async (request) => {
  const clubId = cleanText((request.data as { clubId?: unknown })?.clubId, 100)
  const token = request.auth?.token
  const club = await requireManager(clubId, token?.email, token?.email_verified)
  if (paymentsMode.value() !== 'stripe') {
    throw new HttpsError('failed-precondition', 'Payments are in demo mode; Stripe is not enabled.')
  }
  const stripe = stripeClient()
  let accountId = club.get('stripeAccountId') as string | null
  if (!accountId) {
    const account = await stripe.accounts.create({
      type: 'express',
      country: 'US',
      business_profile: { name: club.get('name') as string, url: club.get('website') as string },
    })
    accountId = account.id
    await club.ref.update({ stripeAccountId: accountId, stripeChargesEnabled: false })
  }
  const account = await stripe.accounts.retrieve(accountId)
  if (account.charges_enabled) {
    await club.ref.update({ stripeChargesEnabled: true })
    return { connected: true as const }
  }
  const link = await stripe.accountLinks.create({
    account: accountId,
    type: 'account_onboarding',
    refresh_url: `${appUrl.value()}/admin?stripe=refresh`,
    return_url: `${appUrl.value()}/admin?stripe=return`,
  })
  return { connected: false as const, url: link.url }
})
