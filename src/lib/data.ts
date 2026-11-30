import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
} from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage'
import { db, functions, storage } from './firebase'
import { decodePath, encodePath } from './geo'
import type {
  Club,
  Donation,
  LngLat,
  Member,
  MembershipSettings,
  MembershipTier,
  OtherFunds,
  Project,
  Supporter,
  SwagItem,
  SwagOrder,
  ProjectMedia,
  Trail,
  TrailUpdate,
} from './types'

const num = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)
const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback)
const lngLat = (v: unknown, fallback: LngLat = [0, 0]): LngLat =>
  Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number') ? [v[0], v[1]] : fallback

const numMap = (v: unknown): Record<string, number> =>
  v && typeof v === 'object'
    ? Object.fromEntries(Object.entries(v).filter((e): e is [string, number] => typeof e[1] === 'number'))
    : {}

function toMembershipSettings(d: DocumentData | undefined): MembershipSettings {
  const mode = d?.mode === 'external' || d?.mode === 'trailosaurus' ? d.mode : 'off'
  const tiers: MembershipTier[] = Array.isArray(d?.tiers)
    ? d.tiers.flatMap((t: DocumentData) =>
        t && typeof t.id === 'string'
          ? [{ id: t.id, name: str(t.name, 'Member'), priceCents: num(t.priceCents), description: str(t.description) }]
          : [],
      )
    : []
  return { mode, externalUrl: str(d?.externalUrl), pitch: str(d?.pitch), tiers }
}

export function toClub(id: string, d: DocumentData): Club {
  return {
    id,
    name: str(d.name, id),
    shortName: str(d.shortName, str(d.name, id)),
    website: str(d.website),
    center: lngLat(d.center, [-83.99, 42.42]),
    zoom: num(d.zoom, 12),
    goalYear: num(d.goalYear, new Date().getFullYear()),
    yearlyGoalCents: num(d.yearlyGoalCents),
    raisedByYear: (d.raisedByYear as Record<string, number> | undefined) ?? {},
    otherFundsByYear: Object.fromEntries(
      Object.entries((d.otherFundsByYear as Record<string, DocumentData> | undefined) ?? {}).map(([year, f]) => [
        year,
        { membershipCents: num(f?.membershipCents), otherCents: num(f?.otherCents) },
      ]),
    ),
    membership: toMembershipSettings(d.membership),
    membershipsByYear: numMap(d.membershipsByYear),
    memberCountByYear: numMap(d.memberCountByYear),
    swagPickupSpots: Array.isArray(d.swagPickupSpots)
      ? d.swagPickupSpots.filter((s: unknown): s is string => typeof s === 'string')
      : [],
    platformFeeBps: num(d.platformFeeBps, 500),
    stripeAccountId: typeof d.stripeAccountId === 'string' ? d.stripeAccountId : null,
    stripeChargesEnabled: d.stripeChargesEnabled === true,
  }
}

export function toTrail(id: string, d: DocumentData): Trail {
  return {
    id,
    clubId: str(d.clubId),
    name: str(d.name, 'Untitled trail'),
    status: d.status === 'planned' ? 'planned' : 'open',
    activities: Array.isArray(d.activities) ? d.activities : [],
    description: str(d.description),
    color: str(d.color, '#B56042'),
    path: decodePath(d.path),
    sortOrder: num(d.sortOrder),
  }
}

export function toProject(id: string, d: DocumentData): Project {
  return {
    id,
    clubId: str(d.clubId),
    trailId: typeof d.trailId === 'string' ? d.trailId : null,
    title: str(d.title, 'Untitled project'),
    summary: str(d.summary),
    description: str(d.description),
    category: d.category ?? 'maintenance',
    costCents: num(d.costCents),
    raisedCents: num(d.raisedCents),
    donorCount: num(d.donorCount),
    location: lngLat(d.location),
    status: d.status === 'funded' || d.status === 'complete' ? d.status : 'funding',
    media: toMedia(d),
    createdAt: num(d.createdAt),
  }
}

function toMedia(d: DocumentData): ProjectMedia[] {
  // Projects saved before galleries had a single photoUrl.
  if (!Array.isArray(d.media))
    return typeof d.photoUrl === 'string' ? [{ kind: 'photo', url: d.photoUrl, stage: 'plan', caption: '' }] : []
  return d.media.flatMap((m: DocumentData): ProjectMedia[] =>
    m && typeof m.url === 'string'
      ? [
          {
            kind: m.kind === 'video' ? 'video' : 'photo',
            url: m.url,
            stage: m.stage === 'done' ? 'done' : 'plan',
            caption: str(m.caption),
          },
        ]
      : [],
  )
}

export function toUpdate(id: string, d: DocumentData): TrailUpdate {
  return {
    id,
    clubId: str(d.clubId),
    projectId: typeof d.projectId === 'string' ? d.projectId : null,
    title: str(d.title),
    body: str(d.body),
    photoUrl: typeof d.photoUrl === 'string' ? d.photoUrl : null,
    createdAt: num(d.createdAt),
  }
}

function toDonation(id: string, d: DocumentData): Donation {
  return {
    id,
    clubId: str(d.clubId),
    projectId: str(d.projectId),
    amountCents: num(d.amountCents),
    feeCents: num(d.feeCents),
    donorName: str(d.donorName),
    donorEmail: str(d.donorEmail),
    message: str(d.message),
    mode: d.mode === 'stripe' ? 'stripe' : 'fake',
    supporterUid: typeof d.supporterUid === 'string' ? d.supporterUid : null,
    createdAt: num(d.createdAt),
  }
}

function toMember(id: string, d: DocumentData): Member {
  return {
    id,
    clubId: str(d.clubId),
    tierId: str(d.tierId),
    tierName: str(d.tierName),
    amountCents: num(d.amountCents),
    feeCents: num(d.feeCents),
    name: str(d.name),
    email: str(d.email),
    mode: d.mode === 'stripe' ? 'stripe' : 'fake',
    supporterUid: typeof d.supporterUid === 'string' ? d.supporterUid : null,
    createdAt: num(d.createdAt),
    expiresAt: num(d.expiresAt),
  }
}

function toSupporter(uid: string, d: DocumentData): Supporter {
  return { uid, name: str(d.name), email: str(d.email), pointsEarned: num(d.pointsEarned), pointsSpent: num(d.pointsSpent) }
}

const optionalNum = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)

export function toSwagItem(id: string, d: DocumentData): SwagItem {
  return {
    id,
    clubId: str(d.clubId),
    name: str(d.name, 'Swag'),
    description: str(d.description),
    photoUrl: typeof d.photoUrl === 'string' ? d.photoUrl : null,
    priceCents: optionalNum(d.priceCents),
    pointsPrice: optionalNum(d.pointsPrice),
    sizes: Array.isArray(d.sizes) ? d.sizes.filter((s: unknown): s is string => typeof s === 'string') : [],
    stock: num(d.stock),
    active: d.active !== false,
    sortOrder: num(d.sortOrder),
  }
}

function toSwagOrder(id: string, d: DocumentData): SwagOrder {
  return {
    id,
    clubId: str(d.clubId),
    itemId: str(d.itemId),
    itemName: str(d.itemName),
    size: str(d.size),
    payWith: d.payWith === 'points' ? 'points' : 'money',
    pointsSpent: num(d.pointsSpent),
    amountCents: num(d.amountCents),
    feeCents: num(d.feeCents),
    name: str(d.name),
    email: str(d.email),
    pickupSpot: str(d.pickupSpot),
    supporterUid: typeof d.supporterUid === 'string' ? d.supporterUid : null,
    status: d.status === 'picked_up' ? 'picked_up' : 'ready',
    oversold: d.oversold === true,
    mode: d.mode === 'stripe' || d.mode === 'points' ? d.mode : 'fake',
    createdAt: num(d.createdAt),
  }
}

type OnError = (err: Error) => void

export function subscribeClub(clubId: string, cb: (club: Club | null) => void, onError: OnError) {
  return onSnapshot(
    doc(db, 'clubs', clubId),
    (snap) => cb(snap.exists() ? toClub(snap.id, snap.data()) : null),
    onError,
  )
}

export function subscribeTrails(clubId: string, cb: (trails: Trail[]) => void, onError: OnError) {
  return onSnapshot(
    collection(db, 'clubs', clubId, 'trails'),
    (snap) =>
      cb(
        snap.docs
          .map((d) => toTrail(d.id, d.data()))
          .toSorted((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
      ),
    onError,
  )
}

export function subscribeProjects(clubId: string, cb: (projects: Project[]) => void, onError: OnError) {
  return onSnapshot(
    collection(db, 'clubs', clubId, 'projects'),
    (snap) =>
      cb(snap.docs.map((d) => toProject(d.id, d.data())).toSorted((a, b) => a.createdAt - b.createdAt)),
    onError,
  )
}

export function subscribeUpdates(clubId: string, cb: (updates: TrailUpdate[]) => void, onError: OnError) {
  return onSnapshot(
    query(collection(db, 'clubs', clubId, 'updates'), orderBy('createdAt', 'desc'), limit(50)),
    (snap) => cb(snap.docs.map((d) => toUpdate(d.id, d.data()))),
    onError,
  )
}

export function subscribeDonations(clubId: string, cb: (donations: Donation[]) => void, onError: OnError) {
  return onSnapshot(
    query(collection(db, 'clubs', clubId, 'donations'), orderBy('createdAt', 'desc'), limit(100)),
    (snap) => cb(snap.docs.map((d) => toDonation(d.id, d.data()))),
    onError,
  )
}

export function subscribeMembers(clubId: string, cb: (members: Member[]) => void, onError: OnError) {
  return onSnapshot(
    query(collection(db, 'clubs', clubId, 'members'), orderBy('createdAt', 'desc')),
    (snap) => cb(snap.docs.map((d) => toMember(d.id, d.data()))),
    onError,
  )
}

export function subscribeSwag(clubId: string, cb: (items: SwagItem[]) => void, onError: OnError) {
  return onSnapshot(
    collection(db, 'clubs', clubId, 'swag'),
    (snap) =>
      cb(
        snap.docs
          .map((d) => toSwagItem(d.id, d.data()))
          .toSorted((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
      ),
    onError,
  )
}

export function subscribeOrders(clubId: string, cb: (orders: SwagOrder[]) => void, onError: OnError) {
  return onSnapshot(
    query(collection(db, 'clubs', clubId, 'orders'), orderBy('createdAt', 'desc')),
    (snap) => cb(snap.docs.map((d) => toSwagOrder(d.id, d.data()))),
    onError,
  )
}

export function subscribeSupporter(clubId: string, uid: string, cb: (s: Supporter | null) => void, onError: OnError) {
  return onSnapshot(
    doc(db, 'clubs', clubId, 'supporters', uid),
    (snap) => cb(snap.exists() ? toSupporter(snap.id, snap.data()) : null),
    onError,
  )
}

export interface MyActivity {
  donations: Donation[]
  members: Member[]
  orders: SwagOrder[]
}

/** A signed-in user's own gifts, memberships and swag orders (rules only allow their own). */
export function subscribeMyActivity(clubId: string, uid: string, cb: (a: MyActivity) => void, onError: OnError) {
  const latest: MyActivity = { donations: [], members: [], orders: [] }
  const mine = (name: string) => query(collection(db, 'clubs', clubId, name), where('supporterUid', '==', uid))
  const newestFirst = <T extends { createdAt: number }>(rows: T[]) => rows.toSorted((a, b) => b.createdAt - a.createdAt)
  const unsubs = [
    onSnapshot(mine('donations'), (snap) => {
      latest.donations = newestFirst(snap.docs.map((d) => toDonation(d.id, d.data())))
      cb({ ...latest })
    }, onError),
    onSnapshot(mine('members'), (snap) => {
      latest.members = newestFirst(snap.docs.map((d) => toMember(d.id, d.data())))
      cb({ ...latest })
    }, onError),
    onSnapshot(mine('orders'), (snap) => {
      latest.orders = newestFirst(snap.docs.map((d) => toSwagOrder(d.id, d.data())))
      cb({ ...latest })
    }, onError),
  ]
  return () => unsubs.forEach((u) => u())
}

export type TrailInput = Omit<Trail, 'id' | 'clubId'>
export type ProjectInput = Omit<Project, 'id' | 'clubId' | 'raisedCents' | 'donorCount' | 'createdAt' | 'status'> & {
  status?: Project['status']
}
export type UpdateInput = Omit<TrailUpdate, 'id' | 'clubId' | 'createdAt'>

export async function saveTrail(clubId: string, id: string | null, input: TrailInput) {
  const data = { ...input, clubId, path: encodePath(input.path) }
  if (id) await setDoc(doc(db, 'clubs', clubId, 'trails', id), data)
  else await addDoc(collection(db, 'clubs', clubId, 'trails'), data)
}

export async function deleteTrail(clubId: string, id: string) {
  await deleteDoc(doc(db, 'clubs', clubId, 'trails', id))
}

export async function saveProject(clubId: string, id: string | null, input: ProjectInput) {
  if (id) await updateDoc(doc(db, 'clubs', clubId, 'projects', id), { ...input, photoUrl: deleteField() })
  else
    await addDoc(collection(db, 'clubs', clubId, 'projects'), {
      ...input,
      clubId,
      raisedCents: 0,
      donorCount: 0,
      createdAt: Date.now(),
    })
}

export async function deleteProject(clubId: string, id: string) {
  await deleteDoc(doc(db, 'clubs', clubId, 'projects', id))
}

export async function saveUpdate(clubId: string, id: string | null, input: UpdateInput) {
  if (id) await updateDoc(doc(db, 'clubs', clubId, 'updates', id), { ...input })
  else await addDoc(collection(db, 'clubs', clubId, 'updates'), { ...input, clubId, createdAt: Date.now() })
}

export async function deleteUpdate(clubId: string, id: string) {
  await deleteDoc(doc(db, 'clubs', clubId, 'updates', id))
}

export type ClubSettingsInput = Pick<
  Club,
  'name' | 'shortName' | 'website' | 'goalYear' | 'yearlyGoalCents' | 'center' | 'zoom'
>

export async function saveClubSettings(clubId: string, input: ClubSettingsInput) {
  await updateDoc(doc(db, 'clubs', clubId), { ...input })
}

/** Membership and other totals are edited on different tabs, so each save only touches its own field. */
export async function saveOtherFunds(clubId: string, year: number, funds: Partial<OtherFunds>) {
  await updateDoc(
    doc(db, 'clubs', clubId),
    Object.fromEntries(Object.entries(funds).map(([field, cents]) => [`otherFundsByYear.${year}.${field}`, cents])),
  )
}

export async function saveMembershipSettings(clubId: string, settings: MembershipSettings) {
  await updateDoc(doc(db, 'clubs', clubId), { membership: settings })
}

export type SwagItemInput = Omit<SwagItem, 'id' | 'clubId'>

/** On edits, `stock` is only written when the manager changed it, so orders placed meanwhile aren't undone. */
export async function saveSwagItem(clubId: string, id: string | null, input: SwagItemInput, stockChanged = true) {
  if (id) {
    const { stock, ...rest } = input
    await updateDoc(doc(db, 'clubs', clubId, 'swag', id), stockChanged ? { ...rest, stock } : rest)
  }
  else await addDoc(collection(db, 'clubs', clubId, 'swag'), { ...input, clubId })
}

export async function deleteSwagItem(clubId: string, id: string) {
  await deleteDoc(doc(db, 'clubs', clubId, 'swag', id))
}

export async function saveSwagPickupSpots(clubId: string, spots: string[]) {
  await updateDoc(doc(db, 'clubs', clubId), { swagPickupSpots: spots })
}

export async function setOrderStatus(clubId: string, orderId: string, status: SwagOrder['status']) {
  await updateDoc(doc(db, 'clubs', clubId, 'orders', orderId), { status })
}

const MAX_PHOTO_PX = 1600

/** Phone photos are often 5+ MB; shrink to WebP before upload so every visitor downloads less. */
async function shrinkPhoto(file: File): Promise<Blob> {
  if (typeof createImageBitmap !== 'function' || file.type === 'image/gif' || file.type === 'image/svg+xml') return file
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, MAX_PHOTO_PX / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.8))
    return blob && blob.type === 'image/webp' && blob.size < file.size ? blob : file
  } catch {
    return file
  }
}

export async function uploadPhoto(clubId: string, file: File): Promise<string> {
  const blob = await shrinkPhoto(file)
  const base = file.name
    .replace(/\.[^.]*$/, '')
    .replace(/[^\w-]+/g, '-')
    .slice(-50)
  const ext = blob.type === 'image/webp' ? 'webp' : (file.name.split('.').pop() ?? 'jpg')
  const photoRef = ref(storage, `clubs/${clubId}/photos/${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${base}.${ext}`)
  await uploadBytes(photoRef, blob, { contentType: blob.type || file.type })
  return getDownloadURL(photoRef)
}

export interface DonationRequest {
  clubId: string
  projectId: string
  amountCents: number
  donorName: string
  donorEmail: string
  message: string
}

export type DonationResult = { mode: 'fake'; ringClosed: boolean } | { mode: 'stripe'; url: string }

export async function startDonation(request: DonationRequest): Promise<DonationResult> {
  const call = httpsCallable<DonationRequest, DonationResult>(functions, 'startDonation')
  return (await call(request)).data
}

export async function connectStripe(clubId: string): Promise<{ connected: boolean; url?: string }> {
  const call = httpsCallable<{ clubId: string }, { connected: boolean; url?: string }>(
    functions,
    'connectStripe',
  )
  return (await call({ clubId })).data
}

export interface MembershipRequest {
  clubId: string
  tierId: string
  name: string
  email: string
}

export type MembershipResult = { mode: 'fake'; expiresAt: number } | { mode: 'stripe'; url: string }

export async function startMembership(request: MembershipRequest): Promise<MembershipResult> {
  const call = httpsCallable<MembershipRequest, MembershipResult>(functions, 'startMembership')
  return (await call(request)).data
}

/** Creates the signed-in user's points record and claims earlier gifts made with the same email. */
export async function syncSupporter(clubId: string): Promise<{ claimed: number }> {
  const call = httpsCallable<{ clubId: string }, { claimed: number }>(functions, 'syncSupporter')
  return (await call({ clubId })).data
}

export interface SwagOrderRequest {
  clubId: string
  itemId: string
  size: string
  payWith: 'points' | 'money'
  pickupSpot: string
  name: string
  email: string
  /** Points or cents shown to the buyer. */
  expectedPrice: number
}

export type SwagOrderResult = { mode: 'points' | 'fake'; orderId: string } | { mode: 'stripe'; url: string }

export async function orderSwag(request: SwagOrderRequest): Promise<SwagOrderResult> {
  const call = httpsCallable<SwagOrderRequest, SwagOrderResult>(functions, 'orderSwag')
  return (await call(request)).data
}
