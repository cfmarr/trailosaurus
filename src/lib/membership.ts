import type { Member } from './types'

const DAY = 86_400_000
export const EXPIRING_DAYS = 30

export type MemberStatus = 'active' | 'expiring' | 'expired'

export function memberStatus(member: Pick<Member, 'expiresAt'>, now = Date.now()): MemberStatus {
  if (member.expiresAt <= now) return 'expired'
  return member.expiresAt - now <= EXPIRING_DAYS * DAY ? 'expiring' : 'active'
}

function csvCell(value: string | number): string {
  const s = String(value)
  // Leading =, +, - or @ would run as a formula in Excel and Sheets.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

export function membersCsv(members: Member[], now = Date.now()): string {
  // Local dates, matching the member list.
  const day = (ms: number) => {
    const d = new Date(ms)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }
  const rows = [
    ['Name', 'Email', 'Membership', 'Paid', 'Joined', 'Expires', 'Status'],
    ...members.map((m) => [
      m.name,
      m.email,
      m.tierName,
      (m.amountCents / 100).toFixed(2),
      day(m.createdAt),
      day(m.expiresAt),
      memberStatus(m, now),
    ]),
  ]
  return rows.map((r) => r.map(csvCell).join(',')).join('\n') + '\n'
}

/** A short id for a new tier; only needs to be unique within one club. */
export function newTierId(): string {
  return crypto.randomUUID().slice(0, 8)
}
