// Seeds the Firebase emulators with the POTOMBA pilot club, its real trail lines
// (from OpenStreetMap, see osm-trails.json) and sample projects/updates.
// Usage: npm run emulators (in another terminal), then npm run seed
// Staging: SEED_PROJECT_ID=<staging project> with GOOGLE_APPLICATION_CREDENTIALS (see seed-staging.yml).
import { readFileSync } from 'node:fs'
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'

const STAGING_PROJECT = process.env.SEED_PROJECT_ID
if (STAGING_PROJECT && !STAGING_PROJECT.includes('staging')) {
  throw new Error(`Refusing to seed ${STAGING_PROJECT}: only staging projects can be reset.`)
}
if (!STAGING_PROJECT) {
  process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080'
  process.env.FIREBASE_AUTH_EMULATOR_HOST ??= '127.0.0.1:9099'
}

const PROJECT_ID = STAGING_PROJECT || 'demo-trailosaurus'
const CLUB_ID = 'potomba'
const MANAGER = { email: 'manager@potomba.test', password: 'trailosaurus', displayName: 'Demo Manager' }
const RIDER = { email: 'rider@potomba.test', password: 'trailosaurus', displayName: 'Sam Rider' }

initializeApp({ projectId: PROJECT_ID })
const db = getFirestore()
const auth = getAuth()

const osm = JSON.parse(readFileSync(new URL('./osm-trails.json', import.meta.url), 'utf8'))
const encode = (path) => JSON.stringify(path)
const poto = osm['48886'].path
const potoLine = poto[0]
const at = (fraction) => potoLine[Math.floor(potoLine.length * fraction)]

// Sample planned trail: a wiggly flow line through the middle of the Poto loop
// toward Crooked Lake. Made up for the demo.
function wiggle(points, amplitude, waves) {
  const out = []
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b] = [points[i], points[i + 1]]
    const steps = 24
    for (let s = 0; s < steps; s++) {
      const t = s / steps
      const dx = b[0] - a[0]
      const dy = b[1] - a[1]
      const len = Math.hypot(dx, dy)
      const offset = Math.sin(t * Math.PI * waves) * amplitude
      out.push([
        Math.round((a[0] + dx * t + (-dy / len) * offset) * 1e5) / 1e5,
        Math.round((a[1] + dy * t + (dx / len) * offset) * 1e5) / 1e5,
      ])
    }
  }
  out.push(points.at(-1))
  return out
}
const flowLine = wiggle(
  [at(0.3), [-84.0055, 42.4125], [-84.0012, 42.4168], [-83.9955, 42.4178], [-83.9917, 42.4168]],
  0.0006,
  3,
)
const flowAt = (fraction) => flowLine[Math.floor((flowLine.length - 1) * fraction)]

const trails = [
  {
    id: 'potawatomi',
    name: 'Potawatomi Trail',
    status: 'open',
    activities: ['bike', 'run', 'hike'],
    description:
      'The Poto: 17 miles of rooty, rolling singletrack around the lakes of Pinckney Recreation Area. Shared with hikers.',
    color: '#B56042',
    path: encode(poto),
    sortOrder: 1,
  },
  {
    id: 'crooked-lake',
    name: 'Crooked Lake Trail',
    status: 'open',
    activities: ['bike', 'run', 'hike'],
    description: 'A 5-mile loop around Crooked Lake, sharing the Poto trailhead.',
    color: '#0B9089',
    path: encode(osm['12381243'].path),
    sortOrder: 2,
  },
  {
    id: 'silver-lake',
    name: 'Silver Lake Trail',
    status: 'open',
    activities: ['bike', 'run', 'hike'],
    description: 'The 2-mile beginner loop from the Silver Lake trailhead.',
    color: '#384041',
    path: encode(osm['12381244'].path),
    sortOrder: 3,
  },
  {
    id: 'flow-line',
    name: 'Pinckney Flow Line',
    status: 'planned',
    activities: ['bike', 'run'],
    description:
      'Sample planned trail: a new flowy connector through the middle of the Poto loop to Crooked Lake. Every feature you fund gets it closer to opening day.',
    color: '#573324',
    path: encode([flowLine]),
    sortOrder: 4,
  },
]

const day = 24 * 60 * 60 * 1000
const now = Date.now()
const projects = [
  {
    id: 'creek-bridge',
    trailId: 'potawatomi',
    title: 'Replace the creek bridge',
    summary: 'The old bridge is rotting through. A new 24 ft bridge keeps riders and runners dry.',
    description:
      'The wooden bridge over the creek has soft boards and a cracked stringer. We will replace it with a 24 ft treated-timber bridge on new footings. Cost covers lumber, hardware and a delivery to the trailhead; volunteers do the build.',
    category: 'bridge',
    costCents: 980_000,
    raisedCents: 612_500,
    donorCount: 143,
    location: at(0.2),
    status: 'funding',
  },
  {
    id: 'hill-reroute',
    trailId: 'potawatomi',
    title: 'Reroute the eroded hill climb',
    summary: 'Swap a fall-line gully for a sustainable switchback climb.',
    description:
      'This climb runs straight down the fall line and turns into a creek every time it rains. A 0.3 mile reroute with two switchbacks fixes it for good. Cost covers a mini-excavator rental, gravel and closure signage.',
    category: 'reroute',
    costCents: 1_250_000,
    raisedCents: 318_000,
    donorCount: 61,
    location: at(0.45),
    status: 'funding',
  },
  {
    id: 'wet-section',
    trailId: 'potawatomi',
    title: 'Armor the wet section',
    summary: 'Stone armoring so the low spot stops turning into a mud pit.',
    description:
      'Hand-placed stone armoring and two drains through the low, wet stretch. Cost covers stone delivery and tools.',
    category: 'drainage',
    costCents: 420_000,
    raisedCents: 391_000,
    donorCount: 88,
    location: at(0.62),
    status: 'funding',
  },
  {
    id: 'trailhead-kiosk',
    trailId: 'potawatomi',
    title: 'New trailhead map kiosk',
    summary: 'A roofed kiosk with a big trail map, rules and a QR code to chip in.',
    description:
      'A timber-framed kiosk at the trailhead with a weatherproof printed map, trail etiquette and a QR code that links right back here.',
    category: 'signage',
    costCents: 150_000,
    raisedCents: 138_000,
    donorCount: 47,
    location: at(0.005),
    status: 'funding',
  },
  {
    id: 'rock-garden',
    trailId: 'potawatomi',
    title: 'Rebuild the rock garden',
    summary: 'Funded! Volunteers rebuilt the rock garden last spring.',
    description: 'Reset and armored the rock garden so it rides as intended. Thank you to every donor.',
    category: 'maintenance',
    costCents: 260_000,
    raisedCents: 260_000,
    donorCount: 72,
    location: at(0.8),
    status: 'complete',
  },
  {
    id: 'flow-corridor',
    trailId: 'flow-line',
    title: 'Flow Line: clear the corridor',
    summary: 'Phase 1: flag, clear and bench-cut the first mile.',
    description:
      'Professional trail builders flag the final line, clear the corridor and bench-cut the first mile of tread.',
    category: 'build',
    costCents: 1_500_000,
    raisedCents: 420_000,
    donorCount: 52,
    location: flowAt(0.2),
    status: 'funding',
  },
  {
    id: 'flow-berms',
    trailId: 'flow-line',
    title: 'Flow Line: berms & rollers',
    summary: 'Machine-built berms and rollers that make it flow.',
    description: 'Twelve machine-built berms and a set of rollers through the middle section.',
    category: 'build',
    costCents: 800_000,
    raisedCents: 95_000,
    donorCount: 19,
    location: flowAt(0.5),
    status: 'funding',
  },
  {
    id: 'flow-boardwalk',
    trailId: 'flow-line',
    title: 'Flow Line: wetland boardwalk',
    summary: '120 ft of boardwalk across the wetland so the trail can connect.',
    description: 'A 120 ft boardwalk on helical piers across the wetland near Crooked Lake.',
    category: 'bridge',
    costCents: 650_000,
    raisedCents: 40_000,
    donorCount: 9,
    location: flowAt(0.85),
    status: 'funding',
  },
  {
    id: 'flow-signs',
    trailId: 'flow-line',
    title: 'Flow Line: wayfinding signs',
    summary: 'Junction signs and difficulty markers for opening day.',
    description: 'Carsonite posts, junction signs and difficulty markers for the full trail.',
    category: 'signage',
    costCents: 80_000,
    raisedCents: 12_500,
    donorCount: 6,
    location: flowAt(0.99),
    status: 'funding',
  },
]

const updates = [
  {
    id: 'bridge-lumber',
    projectId: 'creek-bridge',
    title: 'Lumber quote is in',
    body: 'We locked in a lumber price through spring. Once the ring closes we can schedule the build day.',
    createdAt: now - 3 * day,
  },
  {
    id: 'rock-garden-done',
    projectId: 'rock-garden',
    title: 'Rock garden is rebuilt!',
    body: '31 volunteers moved about 14 tons of rock. Go ride it.',
    createdAt: now - 40 * day,
  },
  {
    id: 'flow-line-approved',
    projectId: null,
    title: 'Flow Line approved for planning',
    body: 'The DNR approved our concept for the Flow Line. Funding the corridor work is the first step.',
    createdAt: now - 10 * day,
  },
]

const year = new Date(now).getFullYear()
const raisedThisYear = projects.reduce((sum, p) => sum + p.raisedCents, 0)

// Sample members, including some due to renew and one lapsed, to show the admin list.
const tierPrice = { individual: [3_500, 'Individual'], family: [6_000, 'Family'], builder: [15_000, 'Trail Builder'] }
const members = [
  ['Avery Sample', 'individual', 20],
  ['Jordan Sample', 'family', 45],
  ['Riley Sample', 'builder', 90],
  ['Casey Sample', 'individual', 120],
  ['Morgan Sample', 'family', 340],
  ['Quinn Sample', 'individual', 352],
  ['Drew Sample', 'individual', 380],
].map(([name, tierId, daysAgo], i) => {
  const [amountCents, tierName] = tierPrice[tierId]
  const createdAt = now - daysAgo * day
  return {
    id: `sample-member-${i + 1}`,
    clubId: CLUB_ID,
    tierId,
    tierName,
    amountCents,
    feeCents: Math.round(amountCents * 0.05),
    name,
    email: `${name.split(' ')[0].toLowerCase()}@example.com`,
    mode: 'fake',
    createdAt,
    expiresAt: createdAt + 365 * day,
  }
})
// Only this year's sign-ups count toward this year's ring.
const joinedThisYear = members.filter((m) => new Date(m.createdAt).getFullYear() === year)
const membershipCents = joinedThisYear.reduce((sum, m) => sum + m.amountCents, 0)

async function ensureUser(user) {
  try {
    return await auth.getUserByEmail(user.email)
  } catch {
    return auth.createUser({ ...user, emailVerified: true })
  }
}

// Demo password accounts back the "Demo manager" / "Demo trail user" buttons. Staging keeps them only
// while it runs as a demo (no Stripe keys); otherwise they're removed.
const demoAccounts = !STAGING_PROJECT || process.env.DEMO_ACCOUNTS === 'true'
async function removeUser(user) {
  const existing = await auth.getUserByEmail(user.email).catch(() => null)
  if (existing) await auth.deleteUser(existing.uid)
}
// Staging still seeds if Firebase Auth isn't set up yet; only the demo buttons are missing.
const rider = await (demoAccounts
  ? Promise.all([ensureUser(MANAGER), ensureUser(RIDER)]).then(([, r]) => r)
  : Promise.all([removeUser(MANAGER), removeUser(RIDER)]).then(() => null)
).catch((err) => {
  if (!STAGING_PROJECT) throw err
  console.log(`::warning::Demo accounts not updated (${err.code ?? err.message}). Turn on Email/Password sign-in in Firebase Auth, then reset again.`)
  return null
})

// Sample swag. Prices and stock are made up for the demo.
const swag = [
  ['tee', 'Trail crew tee', 'Soft cotton tee with the POTOMBA logo.', 2_500, 250, ['S', 'M', 'L', 'XL'], 24],
  ['stickers', 'Sticker pack', 'Three die-cut stickers for your bike, bottle or car.', 500, 40, [], 80],
  ['hat', 'Trucker hat', 'Mesh-back hat, one size.', 2_800, 300, [], 4],
  ['bottle', 'Water bottle', '24 oz bottle that fits most cages.', 1_500, 150, [], 30],
  ['dig-day', 'Dig Day crew shirt', 'Only for points. Thanks for keeping the trails going.', null, 500, ['S', 'M', 'L', 'XL'], 12],
].map(([id, name, description, priceCents, pointsPrice, sizes, stock], i) => ({
  id, name, description, priceCents, pointsPrice, sizes, stock, active: true, sortOrder: i, photoUrl: null,
}))
const pickupSpots = ['Trail work days at the Silver Lake trailhead', 'POTOMBA table at Tuesday club rides']
// The demo rider gave $185 and redeemed a sticker pack (40 pts).
const riderGifts = [
  ['rider-gift-1', 'kiosk', 10_000, 30],
  ['rider-gift-2', 'bridge', 8_500, 12],
]
const clubRef = db.doc(`clubs/${CLUB_ID}`)
// A reset starts clean, so no gifts, orders or members from earlier demo checkouts linger.
await db.recursiveDelete(clubRef)
const batch = db.batch()
batch.set(clubRef, {
  name: 'Potawatomi Mountain Bike Association',
  shortName: 'POTOMBA',
  website: 'https://potomba.org',
  center: [-83.993, 42.425],
  zoom: 12.6,
  goalYear: year,
  yearlyGoalCents: 6_000_000,
  raisedByYear: { [String(year)]: raisedThisYear },
  // Sample number for other fundraising the club enters by hand.
  otherFundsByYear: { [String(year)]: { otherCents: 350_000 } },
  membership: {
    mode: 'trailosaurus',
    externalUrl: '',
    pitch: 'Members fund the tools, materials and volunteer build days that keep Poto, Crooked Lake and Silver Lake riding well.',
    tiers: [
      { id: 'individual', name: 'Individual', priceCents: 3_500, description: '' },
      { id: 'family', name: 'Family', priceCents: 6_000, description: 'Everyone in your household' },
      { id: 'builder', name: 'Trail Builder', priceCents: 15_000, description: 'Includes a POTOMBA trail crew shirt' },
    ],
  },
  membershipsByYear: { [String(year)]: membershipCents },
  memberCountByYear: { [String(year)]: joinedThisYear.length },
  swagPickupSpots: pickupSpots,
  platformFeeBps: 500,
  stripeAccountId: null,
  stripeChargesEnabled: false,
})
for (const email of rider ? [MANAGER.email, 'cfmarr@gmail.com'] : ['cfmarr@gmail.com']) batch.set(clubRef.collection('managers').doc(email), { email })
for (const { id, ...trail } of trails) batch.set(clubRef.collection('trails').doc(id), { clubId: CLUB_ID, ...trail })
// Sample media for the demo: public-domain / CC0 photos from Wikimedia Commons and public YouTube videos.
const photo = (url, caption, stage = 'plan') => ({ kind: 'photo', url, stage, caption })
const video = (url, caption, stage = 'plan') => ({ kind: 'video', url, stage, caption })
const MEDIA = {
  'creek-bridge': [
    photo('https://upload.wikimedia.org/wikipedia/commons/thumb/7/74/Kiwarrak_Mountain_Bike_Park_wooden_bridge_over_gully.jpg/500px-Kiwarrak_Mountain_Bike_Park_wooden_bridge_over_gully.jpg', 'Sample photo: a timber bridge like the one we will build'),
    video('https://www.youtube.com/watch?v=3XBwsJytTSI', 'Sample video: how a heavy-duty trail bridge comes together'),
  ],
  'trailhead-kiosk': [
    photo('https://upload.wikimedia.org/wikipedia/commons/thumb/f/f7/Information_Kiosk_%2854406876692%29.jpg/500px-Information_Kiosk_%2854406876692%29.jpg', 'Sample photo: a roofed kiosk like the one planned'),
  ],
  'rock-garden': [
    photo('https://upload.wikimedia.org/wikipedia/commons/thumb/9/97/BLM-Colorado_Trail_Construction_with_partners_and_volunteers_%2852424704837%29.jpg/500px-BLM-Colorado_Trail_Construction_with_partners_and_volunteers_%2852424704837%29.jpg', 'Sample photo: volunteer build day', 'done'),
  ],
  'flow-corridor': [
    photo('https://upload.wikimedia.org/wikipedia/commons/thumb/3/32/Wilderness_Volunteers%27_Rainbow_Rim_Trail_Extension_Project_2019_%2848883022873%29.jpg/500px-Wilderness_Volunteers%27_Rainbow_Rim_Trail_Extension_Project_2019_%2848883022873%29.jpg', 'Sample photo: clearing a new corridor'),
    video('https://www.youtube.com/watch?v=-TuZ3tE_rWc', 'Sample video: how new singletrack gets built'),
  ],
  'flow-berms': [
    photo('https://upload.wikimedia.org/wikipedia/commons/thumb/c/c2/Hartman_Rocks_Trails_in_Colorado_%2820317421624%29.jpg/500px-Hartman_Rocks_Trails_in_Colorado_%2820317421624%29.jpg', 'Sample photo: the kind of flow we are after'),
  ],
}

projects.forEach(({ id, ...project }, i) =>
  batch.set(clubRef.collection('projects').doc(id), {
    clubId: CLUB_ID,
    media: MEDIA[id] ?? [],
    createdAt: now - (projects.length - i) * day,
    ...project,
  }),
)
for (const { id, ...item } of swag) batch.set(clubRef.collection('swag').doc(id), { clubId: CLUB_ID, ...item })
if (rider) {
  for (const [id, projectKey, amountCents, daysAgo] of riderGifts) {
    const projectId = projects.find((p) => p.id.includes(projectKey))?.id ?? projects[0].id
    batch.set(clubRef.collection('donations').doc(id), {
      clubId: CLUB_ID, projectId, amountCents, feeCents: Math.round(amountCents * 0.05), donorName: RIDER.displayName,
      donorEmail: RIDER.email, message: '', mode: 'fake', supporterUid: rider.uid, createdAt: now - daysAgo * day,
    })
  }
  batch.set(clubRef.collection('supporters').doc(rider.uid), {
    uid: rider.uid, name: RIDER.displayName, email: RIDER.email, pointsEarned: 185, pointsSpent: 40, createdAt: now - 30 * day,
  })
  batch.set(clubRef.collection('orders').doc('rider-order-1'), {
    clubId: CLUB_ID, itemId: 'stickers', itemName: 'Sticker pack', size: '', payWith: 'points', pointsSpent: 40,
    amountCents: 0, feeCents: 0, name: RIDER.displayName, email: RIDER.email, pickupSpot: pickupSpots[1],
    supporterUid: rider.uid, status: 'ready', mode: 'points', createdAt: now - 5 * day,
  })
}
for (const { id, ...member } of members) batch.set(clubRef.collection('members').doc(id), member)
for (const { id, ...update } of updates)
  batch.set(clubRef.collection('updates').doc(id), { clubId: CLUB_ID, photoUrl: null, ...update })
await batch.commit()

console.log(`Seeded club "${CLUB_ID}" with ${trails.length} trails, ${projects.length} projects.`)
if (rider) {
  console.log(`Manager sign-in: ${MANAGER.email} / ${MANAGER.password}`)
  console.log(`Trail user sign-in: ${RIDER.email} / ${RIDER.password}`)
}
