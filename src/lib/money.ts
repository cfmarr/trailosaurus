export const MIN_DONATION_CENTS = 100
export const MAX_DONATION_CENTS = 1_000_000

export function formatCents(cents: number, opts: { exact?: boolean } = {}): string {
  const dollars = cents / 100
  const wholeDollars = Number.isInteger(dollars)
  return dollars.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: opts.exact && !wholeDollars ? 2 : 0,
    maximumFractionDigits: opts.exact ? 2 : 0,
  })
}

/** Compact dollars for tight spaces: $950, $1.4k, $18k, $1.2M. */
export function formatCentsShort(cents: number): string {
  const dollars = Math.round(cents / 100)
  if (dollars < 1000) return `$${dollars}`
  if (dollars < 1_000_000) {
    const k = dollars / 1000
    return `$${k < 10 ? Math.floor(k * 10) / 10 : Math.floor(k)}k`
  }
  return `$${Math.floor(dollars / 100_000) / 10}M`
}

/** Parses a user-typed dollar amount ("12", "$12.50") into cents, or null when invalid. */
export function parseDollars(input: string): number | null {
  const cleaned = input.replace(/[$,\s]/g, '')
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null
  return Math.round(Number(cleaned) * 100)
}

export function platformFeeCents(amountCents: number, feeBps: number): number {
  return Math.round((amountCents * feeBps) / 10_000)
}
