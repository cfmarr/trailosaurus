import { initializeApp } from 'firebase-admin/app'
import { FieldValue, getFirestore, type DocumentSnapshot, type Transaction } from 'firebase-admin/firestore'
import { HttpsError, onCall, onRequest, type CallableRequest } from 'firebase-functions/https'
import { defineSecret, defineString } from 'firebase-functions/params'
import Stripe from 'stripe'

initializeApp()
const db = getFirestore()

/** "fake" records donations instantly with no payment; "stripe" uses Stripe Checkout + Connect. */
const paymentsMode = defineString('PAYMENTS_MODE', { default: 'fake' })
/** Public origin of the web app, used for Stripe redirect URLs. */
/** Lets staging take fake payments (no card charged) until it has Stripe keys. Ignored on other projects. */
const demoPayments = defineString('DEMO_PAYMENTS', { default: 'false' })
const fakePaymentsAllowed = () =>
  process.env.FUNCTIONS_EMULATOR === 'true' ||
  (demoPayments.value() === 'true' && (process.env.GCLOUD_PROJECT ?? '').includes('staging'))
const appUrl = defineString('APP_URL', { default: 'http://localhost:5173' })
const stripeSecretKey = defineSecret('STRIPE_SECRET_KEY')
const stripeWebhookSecret = defineSecret('STRIPE_WEBHOOK_SECRET')

const MIN_DONATION_CENTS = 100
const MAX_DONATION_CENTS = 1_000_000
const DEFAULT_FEE_BPS = 500
const MEMBERSHIP_MS = 365 * 86_400_000
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

interface DonationInput {
  clubId: string
  projectId: string
  amountCents: number
  donorName: string
  donorEmail: string
  message: string
  /** Signed-in giver who earns points, if any. */
  supporterUid?: string | null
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
  if (donorEmail && !EMAIL_RE.test(donorEmail)) {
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

/** Every whole dollar given or spent on a membership earns one point. */
function pointsFor(cents: number): number {
  return Math.max(0, Math.floor(cents / 100))
}

/** Points only go to accounts with a verified email, since gifts are later matched by email. */
function verifiedUid(request: CallableRequest): string | null {
  return request.auth && request.auth.token.email_verified === true ? request.auth.uid : null
}

function awardPoints(tx: Transaction, clubId: string, uid: string | null | undefined, cents: number) {
  if (!uid) return
  tx.set(
    db.doc(`clubs/${clubId}/supporters/${uid}`),
    { uid, pointsEarned: FieldValue.increment(pointsFor(cents)) },
    { merge: true },
  )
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
      supporterUid: input.supporterUid ?? null,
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
    awardPoints(tx, input.clubId, input.supporterUid, input.amountCents)
    return { ringClosed }
  })
}

interface MembershipInput {
  clubId: string
  tierId: string
  name: string
  email: string
}

interface MembershipRecord extends MembershipInput {
  tierName: string
  amountCents: number
  supporterUid: string | null
}

function parseMembershipInput(data: unknown): MembershipInput {
  const d = (data ?? {}) as Record<string, unknown>
  const clubId = cleanText(d.clubId, 100)
  const tierId = cleanText(d.tierId, 40)
  if (!clubId || !tierId) throw new HttpsError('invalid-argument', 'Pick a membership.')
  const name = cleanText(d.name, 80)
  if (!name) throw new HttpsError('invalid-argument', 'Members need a name.')
  const email = cleanText(d.email, 200)
  if (!EMAIL_RE.test(email)) throw new HttpsError('invalid-argument', 'That email address does not look right.')
  return { clubId, tierId, name, email }
}

/** The price always comes from the club's saved tiers, never from the caller. */
function findTier(club: DocumentSnapshot, tierId: string): { name: string; priceCents: number } {
  if (club.get('membership.mode') !== 'trailosaurus') {
    throw new HttpsError('failed-precondition', 'This club does not sell memberships here.')
  }
  const tiers = club.get('membership.tiers') as { id?: unknown; name?: unknown; priceCents?: unknown }[] | undefined
  const tier = (Array.isArray(tiers) ? tiers : []).find((t) => t?.id === tierId)
  const priceCents = tier?.priceCents
  if (
    !tier ||
    typeof priceCents !== 'number' ||
    !Number.isInteger(priceCents) ||
    priceCents < MIN_DONATION_CENTS ||
    priceCents > MAX_DONATION_CENTS
  ) {
    throw new HttpsError('not-found', 'That membership is no longer offered.')
  }
  return { name: typeof tier.name === 'string' ? tier.name : 'Member', priceCents }
}

/** Records a year of membership and adds it to the club's totals. Idempotent on memberId. */
async function recordMembership(
  memberId: string,
  input: MembershipRecord,
  mode: 'fake' | 'stripe',
  feeCents?: number,
): Promise<{ expiresAt: number }> {
  const clubRef = db.doc(`clubs/${input.clubId}`)
  const memberRef = clubRef.collection('members').doc(memberId)
  return db.runTransaction(async (tx: Transaction) => {
    const [club, existing] = await Promise.all([tx.get(clubRef), tx.get(memberRef)])
    if (existing.exists) return { expiresAt: existing.get('expiresAt') as number }
    if (!club.exists) throw new HttpsError('not-found', 'Club not found.')
    const now = Date.now()
    const expiresAt = now + MEMBERSHIP_MS
    const year = new Date(now).getFullYear()
    tx.set(memberRef, {
      ...input,
      feeCents: feeCents ?? feeFor(input.amountCents, club),
      mode,
      createdAt: now,
      expiresAt,
    })
    tx.update(clubRef, {
      [`membershipsByYear.${year}`]: FieldValue.increment(input.amountCents),
      [`memberCountByYear.${year}`]: FieldValue.increment(1),
    })
    awardPoints(tx, input.clubId, input.supporterUid, input.amountCents)
    return { expiresAt }
  })
}

/** Starts a membership purchase, the same way as startDonation. */
export const startMembership = onCall({ secrets: [stripeSecretKey] }, async (request) => {
  const input = parseMembershipInput(request.data)
  const club = await db.doc(`clubs/${input.clubId}`).get()
  if (!club.exists) throw new HttpsError('not-found', 'Club not found.')
  const tier = findTier(club, input.tierId)
  const record: MembershipRecord = {
    ...input,
    tierName: tier.name,
    amountCents: tier.priceCents,
    supporterUid: verifiedUid(request),
  }

  if (paymentsMode.value() !== 'stripe') {
    if (!fakePaymentsAllowed()) {
      throw new HttpsError('failed-precondition', 'Memberships are not enabled yet.')
    }
    const { expiresAt } = await recordMembership(club.ref.collection('members').doc().id, record, 'fake')
    return { mode: 'fake' as const, expiresAt }
  }

  const accountId = club.get('stripeAccountId') as string | null
  if (!accountId || !club.get('stripeChargesEnabled')) {
    throw new HttpsError('failed-precondition', 'This club is not accepting payments yet.')
  }
  const feeCents = feeFor(tier.priceCents, club)
  const session = await stripeClient().checkout.sessions.create({
    mode: 'payment',
    customer_email: input.email,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: 'usd',
          unit_amount: tier.priceCents,
          product_data: {
            name: `${club.get('name') as string}: ${tier.name} membership`,
            description: 'One year of membership',
          },
        },
      },
    ],
    payment_intent_data: {
      application_fee_amount: feeCents,
      transfer_data: { destination: accountId },
    },
    metadata: {
      kind: 'membership',
      clubId: input.clubId,
      tierId: input.tierId,
      tierName: tier.name,
      memberName: input.name,
      supporterUid: record.supporterUid ?? '',
      feeCents: String(feeCents),
    },
    success_url: `${appUrl.value()}/?joined={CHECKOUT_SESSION_ID}`,
    cancel_url: `${appUrl.value()}/`,
  })
  return { mode: 'stripe' as const, url: session.url }
})

/**
 * Starts a donation. In fake mode it is recorded immediately; in Stripe mode the
 * caller is sent to Stripe Checkout and the webhook records it once paid.
 */
export const startDonation = onCall({ secrets: [stripeSecretKey] }, async (request) => {
  const input = { ...parseDonationInput(request.data), supporterUid: verifiedUid(request) }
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
    if (!fakePaymentsAllowed()) {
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
      supporterUid: input.supporterUid ?? '',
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
      if (session.payment_status === 'paid' && meta.kind === 'swag' && meta.clubId && meta.itemId) {
        await recordSwagOrder(
          session.id,
          {
            clubId: meta.clubId,
            itemId: meta.itemId,
            itemName: meta.itemName ?? '',
            size: meta.size ?? '',
            pickupSpot: meta.pickupSpot ?? '',
            name: meta.buyerName ?? '',
            email: session.customer_details?.email ?? '',
            supporterUid: meta.supporterUid || null,
            payWith: 'money',
            amountCents: session.amount_total ?? 0,
            pointsSpent: 0,
          },
          'stripe',
          meta.feeCents ? Number(meta.feeCents) : undefined,
        )
      } else if (session.payment_status === 'paid' && meta.kind === 'membership' && meta.clubId && meta.tierId) {
        await recordMembership(
          session.id,
          {
            clubId: meta.clubId,
            tierId: meta.tierId,
            tierName: meta.tierName ?? '',
            name: meta.memberName ?? '',
            email: session.customer_details?.email ?? '',
            amountCents: session.amount_total ?? 0,
            supporterUid: meta.supporterUid || null,
          },
          'stripe',
          meta.feeCents ? Number(meta.feeCents) : undefined,
        )
      } else if (session.payment_status === 'paid' && meta.clubId && meta.projectId) {
        await recordDonation(
          session.id,
          {
            clubId: meta.clubId,
            projectId: meta.projectId,
            amountCents: session.amount_total ?? 0,
            donorName: meta.donorName ?? '',
            donorEmail: session.customer_details?.email ?? '',
            message: meta.message ?? '',
            supporterUid: meta.supporterUid || null,
          },
          'stripe',
          meta.feeCents ? Number(meta.feeCents) : undefined,
        )
      }
    }
    res.json({ received: true })
  },
)

/**
 * Creates the signed-in user's points record for a club and claims earlier gifts and
 * memberships made with the same (verified) email, so giving before signing up still counts.
 */
export const syncSupporter = onCall(async (request) => {
  const clubId = cleanText((request.data as { clubId?: unknown })?.clubId, 100)
  const uid = verifiedUid(request)
  const email = request.auth?.token.email
  if (!uid || !email) throw new HttpsError('unauthenticated', 'Sign in with a verified email first.')
  const clubRef = db.doc(`clubs/${clubId}`)
  const emails = [...new Set([email, email.toLowerCase()])]
  const [club, donations, members] = await Promise.all([
    clubRef.get(),
    clubRef.collection('donations').where('donorEmail', 'in', emails).limit(500).get(),
    clubRef.collection('members').where('email', 'in', emails).limit(500).get(),
  ])
  if (!club.exists) throw new HttpsError('not-found', 'Club not found.')
  const supporterRef = clubRef.collection('supporters').doc(uid)
  const candidates = [...donations.docs, ...members.docs].filter((d) => !d.get('supporterUid')).map((d) => d.ref)
  return db.runTransaction(async (tx: Transaction) => {
    const [supporter, ...docs] = await Promise.all([tx.get(supporterRef), ...candidates.map((ref) => tx.get(ref))])
    const unclaimed = docs.filter((d) => d.exists && !d.get('supporterUid'))
    const points = unclaimed.reduce((sum, d) => sum + pointsFor((d.get('amountCents') as number) ?? 0), 0)
    for (const d of unclaimed) tx.update(d.ref, { supporterUid: uid })
    tx.set(
      supporterRef,
      {
        uid,
        email,
        name: cleanText(request.auth?.token.name, 80) || (supporter.get('name') as string | undefined) || '',
        pointsEarned: FieldValue.increment(points),
        ...(supporter.exists ? {} : { pointsSpent: 0, createdAt: Date.now() }),
      },
      { merge: true },
    )
    return { claimed: unclaimed.length }
  })
})

interface SwagOrderRecord {
  clubId: string
  itemId: string
  itemName: string
  size: string
  pickupSpot: string
  name: string
  email: string
  supporterUid: string | null
  payWith: 'points' | 'money'
  amountCents: number
  pointsSpent: number
}

/** Records a paid swag order and takes it out of stock. Idempotent on orderId. */
async function recordSwagOrder(
  orderId: string,
  input: SwagOrderRecord,
  mode: 'fake' | 'stripe',
  feeCents?: number,
): Promise<void> {
  const clubRef = db.doc(`clubs/${input.clubId}`)
  const orderRef = clubRef.collection('orders').doc(orderId)
  const itemRef = clubRef.collection('swag').doc(input.itemId)
  await db.runTransaction(async (tx: Transaction) => {
    const [club, item, existing] = await Promise.all([tx.get(clubRef), tx.get(itemRef), tx.get(orderRef)])
    if (existing.exists) return
    if (!club.exists) throw new HttpsError('not-found', 'Club not found.')
    // Someone else may have taken the last one while this buyer was in Checkout; flag it for the club.
    const oversold = !item.exists || ((item.get('stock') as number) ?? 0) < 1
    tx.set(orderRef, {
      ...input,
      feeCents: feeCents ?? feeFor(input.amountCents, club),
      status: 'ready',
      oversold,
      mode,
      createdAt: Date.now(),
    })
    if (!oversold) tx.update(itemRef, { stock: FieldValue.increment(-1) })
  })
}

function parseSwagOrder(data: unknown) {
  const d = (data ?? {}) as Record<string, unknown>
  const clubId = cleanText(d.clubId, 100)
  const itemId = cleanText(d.itemId, 100)
  if (!clubId || !itemId) throw new HttpsError('invalid-argument', 'Pick an item.')
  const payWith = d.payWith === 'points' ? ('points' as const) : ('money' as const)
  return {
    clubId,
    itemId,
    payWith,
    size: cleanText(d.size, 40),
    pickupSpot: cleanText(d.pickupSpot, 120),
    name: cleanText(d.name, 80),
    email: cleanText(d.email, 200),
    /** The price the buyer saw, in points or cents; a changed price is refused rather than charged. */
    expectedPrice: typeof d.expectedPrice === 'number' ? d.expectedPrice : null,
  }
}

/** Orders swag for pickup, paid with points (instantly) or money (fake or Stripe Checkout). */
export const orderSwag = onCall({ secrets: [stripeSecretKey] }, async (request) => {
  const input = parseSwagOrder(request.data)
  const clubRef = db.doc(`clubs/${input.clubId}`)
  const itemRef = clubRef.collection('swag').doc(input.itemId)
  const [club, item] = await Promise.all([clubRef.get(), itemRef.get()])
  if (!club.exists || !item.exists || item.get('active') === false) {
    throw new HttpsError('not-found', 'That item is no longer available.')
  }
  if (((item.get('stock') as number) ?? 0) < 1) throw new HttpsError('failed-precondition', 'Sorry, that item is sold out.')
  const sizes = (item.get('sizes') as unknown[] | undefined) ?? []
  if (sizes.length > 0 && !sizes.includes(input.size)) throw new HttpsError('invalid-argument', 'Pick a size.')
  if (sizes.length === 0) input.size = ''
  const spots = (club.get('swagPickupSpots') as unknown[] | undefined) ?? []
  if (spots.length > 0 && !spots.includes(input.pickupSpot)) {
    throw new HttpsError('invalid-argument', 'Pick where to get it.')
  }
  const uid = verifiedUid(request)
  const itemName = (item.get('name') as string) ?? 'Swag'

  if (input.payWith === 'points') {
    const pointsPrice = item.get('pointsPrice')
    if (typeof pointsPrice !== 'number' || !Number.isInteger(pointsPrice) || pointsPrice < 1) {
      throw new HttpsError('failed-precondition', 'This item cannot be bought with points.')
    }
    if (input.expectedPrice !== pointsPrice) {
      throw new HttpsError('failed-precondition', 'The price just changed. Please check it and try again.')
    }
    if (!uid) throw new HttpsError('unauthenticated', 'Sign in to use your points.')
    const supporterRef = clubRef.collection('supporters').doc(uid)
    const orderRef = clubRef.collection('orders').doc()
    await db.runTransaction(async (tx: Transaction) => {
      const [freshItem, supporter] = await Promise.all([tx.get(itemRef), tx.get(supporterRef)])
      if (freshItem.get('pointsPrice') !== pointsPrice) {
        throw new HttpsError('failed-precondition', 'The price just changed. Please check it and try again.')
      }
      if (((freshItem.get('stock') as number) ?? 0) < 1) {
        throw new HttpsError('failed-precondition', 'Sorry, that item is sold out.')
      }
      const balance = ((supporter.get('pointsEarned') as number) ?? 0) - ((supporter.get('pointsSpent') as number) ?? 0)
      if (balance < pointsPrice) throw new HttpsError('failed-precondition', 'You do not have enough points yet.')
      tx.set(orderRef, {
        clubId: input.clubId,
        itemId: input.itemId,
        itemName,
        size: input.size,
        pickupSpot: input.pickupSpot,
        name: input.name || ((supporter.get('name') as string) ?? ''),
        email: request.auth?.token.email ?? '',
        supporterUid: uid,
        payWith: 'points',
        amountCents: 0,
        pointsSpent: pointsPrice,
        feeCents: 0,
        status: 'ready',
        mode: 'points',
        createdAt: Date.now(),
      })
      tx.update(supporterRef, { pointsSpent: FieldValue.increment(pointsPrice) })
      tx.update(itemRef, { stock: FieldValue.increment(-1) })
    })
    return { mode: 'points' as const, orderId: orderRef.id }
  }

  const priceCents = item.get('priceCents')
  if (
    typeof priceCents !== 'number' ||
    !Number.isInteger(priceCents) ||
    priceCents < MIN_DONATION_CENTS ||
    priceCents > MAX_DONATION_CENTS
  ) {
    throw new HttpsError('failed-precondition', 'This item can only be had with points.')
  }
  if (input.expectedPrice !== priceCents) {
    throw new HttpsError('failed-precondition', 'The price just changed. Please check it and try again.')
  }
  if (!input.name) throw new HttpsError('invalid-argument', 'Add your name for pickup.')
  if (!EMAIL_RE.test(input.email)) throw new HttpsError('invalid-argument', 'That email address does not look right.')
  const { expectedPrice: _seen, ...order } = input
  const record: SwagOrderRecord = {
    ...order,
    itemName,
    supporterUid: uid,
    payWith: 'money',
    amountCents: priceCents,
    pointsSpent: 0,
  }

  if (paymentsMode.value() !== 'stripe') {
    if (!fakePaymentsAllowed()) {
      throw new HttpsError('failed-precondition', 'Swag sales are not enabled yet.')
    }
    const orderId = clubRef.collection('orders').doc().id
    await recordSwagOrder(orderId, record, 'fake')
    return { mode: 'fake' as const, orderId }
  }

  const accountId = club.get('stripeAccountId') as string | null
  if (!accountId || !club.get('stripeChargesEnabled')) {
    throw new HttpsError('failed-precondition', 'This club is not accepting payments yet.')
  }
  const feeCents = feeFor(priceCents, club)
  const session = await stripeClient().checkout.sessions.create({
    mode: 'payment',
    customer_email: input.email,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: 'usd',
          unit_amount: priceCents,
          product_data: {
            name: input.size ? `${itemName} (${input.size})` : itemName,
            description: `Pick up: ${input.pickupSpot || (club.get('name') as string)}`,
          },
        },
      },
    ],
    payment_intent_data: {
      application_fee_amount: feeCents,
      transfer_data: { destination: accountId },
    },
    metadata: {
      kind: 'swag',
      clubId: input.clubId,
      itemId: input.itemId,
      itemName,
      size: input.size,
      pickupSpot: input.pickupSpot,
      buyerName: input.name,
      supporterUid: uid ?? '',
      feeCents: String(feeCents),
    },
    success_url: `${appUrl.value()}/?ordered={CHECKOUT_SESSION_ID}`,
    cancel_url: `${appUrl.value()}/account`,
  })
  return { mode: 'stripe' as const, url: session.url }
})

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
