import { Alert, Button, Chip, Group, Modal, Paper, Stack, Text, TextInput, Title } from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'
import { IconExternalLink, IconIdBadge2, IconInfoCircle } from '@tabler/icons-react'
import { useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { useClubData } from '../lib/ClubDataContext'
import { startMembership } from '../lib/data'
import { useEmulators } from '../lib/firebase'
import { formatCents, platformFeeCents } from '../lib/money'
import { formatPoints, pointsFor } from '../lib/points'
import { clubRing, ringProgress } from '../lib/rings'
import type { Club, MembershipTier } from '../lib/types'
import { Confetti } from './Celebration'
import { RingLegend } from './RingLegend'
import { RING_COLORS, Rings } from './Rings'

function externalHost(url: string): string | null {
  try {
    const u = new URL(url)
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.hostname.replace(/^www\./, '') : null
  } catch {
    return null
  }
}

/** "Become a member" card: joins here, or links out to the club's own membership site. */
export function MembershipCard({ club }: { club: Club }) {
  const [joining, setJoining] = useState(false)
  const { mode, pitch, tiers, externalUrl } = club.membership
  const host = mode === 'external' ? externalHost(externalUrl) : null
  // Without Stripe connected every checkout would fail, so only the emulator can sell before then.
  const sellsHere = mode === 'trailosaurus' && tiers.length > 0 && (club.stripeChargesEnabled || useEmulators)
  if (!sellsHere && !host) return null
  const joinedThisYear = club.memberCountByYear[String(club.goalYear)] ?? 0

  return (
    <Paper withBorder radius="lg" p="md">
      <Group gap="xs" mb={6} wrap="nowrap">
        <IconIdBadge2 size={22} color="var(--mantine-color-blaze-4)" />
        <Title order={4}>Become a {club.shortName} member</Title>
      </Group>
      <Text size="sm" mb="sm">
        {pitch || `Members keep ${club.shortName} building and fixing trails all year.`}
      </Text>
      {sellsHere ? (
        <>
          <Stack gap={4} mb="sm">
            {tiers.map((t) => (
              <Group key={t.id} justify="space-between" wrap="nowrap" gap="xs">
                <div style={{ minWidth: 0 }}>
                  <Text size="sm" fw={600}>
                    {t.name}
                  </Text>
                  {t.description && (
                    <Text size="xs" c="dimmed">
                      {t.description}
                    </Text>
                  )}
                </div>
                <Text size="sm" fw={700} className="num" style={{ whiteSpace: 'nowrap' }}>
                  {formatCents(t.priceCents)}/yr
                </Text>
              </Group>
            ))}
          </Stack>
          <Button fullWidth className="cta-donate" onClick={() => setJoining(true)}>
            Join {club.shortName}
          </Button>
          {joinedThisYear > 0 && (
            <Text size="xs" c="dimmed" ta="center" mt={6}>
              {joinedThisYear.toLocaleString()} joined in {club.goalYear}
            </Text>
          )}
        </>
      ) : (
        <Button
          fullWidth
          component="a"
          href={externalUrl}
          target="_blank"
          rel="noopener noreferrer"
          rightSection={<IconExternalLink size={16} />}
        >
          Join on {host}
        </Button>
      )}
      {joining && <JoinModal club={club} onClose={() => setJoining(false)} />}
    </Paper>
  )
}

function JoinModal({ club, onClose }: { club: Club; onClose: () => void }) {
  const isMobile = useMediaQuery('(max-width: 48em)')
  const [done, setDone] = useState<{ tier: MembershipTier; expiresAt: number } | null>(null)
  return (
    <Modal
      opened
      onClose={onClose}
      fullScreen={isMobile}
      size="md"
      radius="lg"
      title={done ? null : <Text fw={700}>Join {club.shortName}</Text>}
    >
      {done ? <Welcome {...done} onClose={onClose} /> : <JoinForm club={club} onDone={setDone} />}
    </Modal>
  )
}

function JoinForm({ club, onDone }: { club: Club; onDone: (r: { tier: MembershipTier; expiresAt: number }) => void }) {
  const { tiers } = club.membership
  const [tierId, setTierId] = useState(tiers[0]?.id ?? '')
  const { user, supporter } = useAuth()
  const [name, setName] = useState(supporter?.name || user?.displayName || '')
  const [email, setEmail] = useState(user?.email ?? '')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const tier = tiers.find((t) => t.id === tierId)
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  const ready = !!tier && name.trim() !== '' && emailValid

  async function submit() {
    if (!tier || !ready) return
    setSubmitting(true)
    setError(null)
    try {
      const result = await startMembership({ clubId: club.id, tierId: tier.id, name, email })
      if (result.mode === 'stripe') {
        window.location.assign(result.url)
        return
      }
      onDone({ tier, expiresAt: result.expiresAt })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
      setSubmitting(false)
    }
  }

  return (
    <Stack gap="md">
      <Chip.Group multiple={false} value={tierId} onChange={setTierId}>
        <Group gap="xs">
          {tiers.map((t) => (
            <Chip key={t.id} value={t.id} size="md" color="forest">
              {t.name} · {formatCents(t.priceCents)}
            </Chip>
          ))}
        </Group>
      </Chip.Group>
      {tier?.description && (
        <Text size="sm" c="dimmed">
          {tier.description}
        </Text>
      )}
      <TextInput label="Name" required value={name} onChange={(e) => setName(e.currentTarget.value)} data-autofocus />
      <TextInput
        label="Email"
        required
        description="So the club can reach you about your membership"
        type="email"
        placeholder="you@example.com"
        value={email}
        onChange={(e) => setEmail(e.currentTarget.value)}
        error={email && !emailValid ? 'That email address does not look right' : undefined}
      />
      {useEmulators && (
        <Alert icon={<IconInfoCircle />} color="yellow" variant="light" p="xs">
          Demo mode: no card is charged.
        </Alert>
      )}
      {error && (
        <Alert color="red" variant="light" p="xs">
          {error}
        </Alert>
      )}
      <Button size="lg" className="cta-donate" disabled={!ready} loading={submitting} onClick={submit}>
        {tier ? `Join for ${formatCents(tier.priceCents, { exact: true })} a year` : 'Pick a membership'}
      </Button>
      {tier && (
        <Text size="xs" c="dimmed" ta="center">
          {club.shortName} receives{' '}
          {formatCents(tier.priceCents - platformFeeCents(tier.priceCents, club.platformFeeBps), { exact: true })}.{' '}
          {club.platformFeeBps / 100}% keeps Trailosaurus running.
          {user?.emailVerified && ` You'll earn ${formatPoints(pointsFor(tier.priceCents))}.`}
        </Text>
      )}
    </Stack>
  )
}

function Welcome({ tier, expiresAt, onClose }: { tier: MembershipTier; expiresAt: number; onClose: () => void }) {
  // Read the live club so the ring animates up with the new membership.
  const { club } = useClubData()
  const totals = club ? clubRing(club) : null
  return (
    <Stack align="center" gap="md" py="md" style={{ position: 'relative' }}>
      <Confetti pieces={30} />
      <Title order={2} ta="center">
        Welcome to {club?.shortName ?? 'the club'}!
      </Title>
      <Text ta="center" c="dimmed">
        Your {tier.name} membership is good through{' '}
        {new Date(expiresAt).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}.
      </Text>
      {club && totals && (
        <>
          <Rings size={150} thickness={16} rings={[{ progress: ringProgress(totals), color: RING_COLORS.club }]} />
          <RingLegend items={[{ label: `${club.shortName} ${club.goalYear} goal`, color: RING_COLORS.club, totals }]} />
        </>
      )}
      <Button fullWidth onClick={onClose}>
        Back to the map
      </Button>
    </Stack>
  )
}
