import { describe, expect, it } from 'vitest'
import { memberStatus, membersCsv } from './membership'
import type { Member } from './types'

const DAY = 86_400_000
const now = Date.UTC(2026, 10, 28)
const member = (over: Partial<Member>): Member => ({
  id: 'm',
  clubId: 'c',
  tierId: 't',
  tierName: 'Individual',
  supporterUid: null,
  amountCents: 3500,
  feeCents: 175,
  name: 'Pat',
  email: 'pat@example.com',
  mode: 'fake',
  createdAt: now - 10 * DAY,
  expiresAt: now + 355 * DAY,
  ...over,
})

describe('memberStatus', () => {
  it('flags memberships in their last 30 days and past their end', () => {
    expect(memberStatus(member({}), now)).toBe('active')
    expect(memberStatus(member({ expiresAt: now + 30 * DAY }), now)).toBe('expiring')
    expect(memberStatus(member({ expiresAt: now }), now)).toBe('expired')
  })
})

describe('membersCsv', () => {
  it('writes a header and one row per member', () => {
    expect(membersCsv([member({})], now)).toBe(
      'Name,Email,Membership,Paid,Joined,Expires,Status\nPat,pat@example.com,Individual,35.00,2026-11-18,2027-11-18,active\n',
    )
  })
  it('quotes commas and quotes, and defuses spreadsheet formulas', () => {
    const csv = membersCsv([member({ name: 'Lee, "Trail" Boss', email: '=HYPERLINK("x")' })], now)
    expect(csv).toContain('"Lee, ""Trail"" Boss"')
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`)
    expect(membersCsv([member({ name: 'Pat\r=1+1' })], now)).toContain('"Pat\r=1+1"')
  })
})
