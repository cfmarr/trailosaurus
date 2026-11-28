import {
  Alert,
  Button,
  Chip,
  Group,
  Modal,
  Stack,
  Text,
  TextInput,
  Textarea,
  Title,
} from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'
import { IconInfoCircle, IconShare } from '@tabler/icons-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { useClubData } from '../lib/ClubDataContext'
import { startDonation } from '../lib/data'
import { useEmulators } from '../lib/firebase'
import { formatPoints, pointsFor } from '../lib/points'
import { formatCents, MAX_DONATION_CENTS, MIN_DONATION_CENTS, parseDollars, platformFeeCents } from '../lib/money'
import {
  clubRing,
  closeRingAmount,
  PRESET_AMOUNTS_CENTS,
  projectRing,
  ringProgress,
  trailRing,
} from '../lib/rings'
import type { Project } from '../lib/types'
import { Confetti } from './Celebration'
import { RingLegend } from './RingLegend'
import { RING_COLORS, Rings } from './Rings'

interface DonateModalProps {
  project: Project
  initialAmountCents: number | null
  onClose: () => void
}

export function DonateModal({ project, initialAmountCents, onClose }: DonateModalProps) {
  const isMobile = useMediaQuery('(max-width: 48em)')
  const [done, setDone] = useState<{ amountCents: number; ringClosed: boolean } | null>(null)
  return (
    <Modal
      opened
      onClose={onClose}
      fullScreen={isMobile}
      size="md"
      radius="lg"
      title={done ? null : <Text fw={700}>Chip in</Text>}
      withCloseButton
    >
      {done ? (
        <ThankYou project={project} {...done} onClose={onClose} />
      ) : (
        <DonateForm project={project} initialAmountCents={initialAmountCents} onDone={setDone} />
      )}
    </Modal>
  )
}

function DonateForm({
  project,
  initialAmountCents,
  onDone,
}: {
  project: Project
  initialAmountCents: number | null
  onDone: (result: { amountCents: number; ringClosed: boolean }) => void
}) {
  const { club, clubId } = useClubData()
  const closeAmount = closeRingAmount(project)
  const presets = [...new Set([...PRESET_AMOUNTS_CENTS, ...(closeAmount ? [closeAmount] : [])])].sort(
    (a, b) => a - b,
  )
  const initialIsPreset = initialAmountCents !== null && presets.includes(initialAmountCents)
  const [choice, setChoice] = useState<string>(
    initialAmountCents === null ? String(PRESET_AMOUNTS_CENTS[1]) : initialIsPreset ? String(initialAmountCents) : 'other',
  )
  const [custom, setCustom] = useState(
    initialAmountCents !== null && !initialIsPreset ? String(initialAmountCents / 100) : '',
  )
  const { user, supporter } = useAuth()
  const [donorName, setDonorName] = useState(supporter?.name || user?.displayName || '')
  const [donorEmail, setDonorEmail] = useState(user?.email ?? '')
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const amountCents = choice === 'other' ? parseDollars(custom) : Number(choice)
  const amountValid = amountCents !== null && amountCents >= MIN_DONATION_CENTS && amountCents <= MAX_DONATION_CENTS
  const feeBps = club?.platformFeeBps ?? 500
  const clubGets = amountValid ? amountCents - platformFeeCents(amountCents, feeBps) : 0

  async function submit() {
    if (!amountValid) return
    setSubmitting(true)
    setError(null)
    try {
      const result = await startDonation({
        clubId,
        projectId: project.id,
        amountCents,
        donorName,
        donorEmail,
        message,
      })
      if (result.mode === 'stripe') {
        window.location.assign(result.url)
        return
      }
      onDone({ amountCents, ringClosed: result.ringClosed })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
      setSubmitting(false)
    }
  }

  return (
    <Stack gap="md">
      <div>
        <Title order={3} lh={1.15}>
          {project.title}
        </Title>
        <Text size="sm" c="dimmed">
          {formatCents(Math.max(0, project.costCents - project.raisedCents))} to go to close this ring
        </Text>
      </div>

      <Chip.Group multiple={false} value={choice} onChange={setChoice}>
        <Group gap="xs">
          {presets.map((cents) => (
            <Chip key={cents} value={String(cents)} size="md" color={cents === closeAmount ? 'blaze' : 'forest'}>
              {cents === closeAmount ? `Close it · ${formatCents(cents, { exact: true })}` : formatCents(cents)}
            </Chip>
          ))}
          <Chip value="other" size="md">
            Other
          </Chip>
        </Group>
      </Chip.Group>

      {choice === 'other' && (
        <TextInput
          label="Amount"
          placeholder="25"
          leftSection="$"
          inputMode="decimal"
          value={custom}
          onChange={(e) => setCustom(e.currentTarget.value)}
          error={custom && !amountValid ? 'Enter an amount from $1 to $10,000' : undefined}
          data-autofocus
        />
      )}

      <TextInput
        label="Your name (optional)"
        placeholder="Trail friend"
        value={donorName}
        onChange={(e) => setDonorName(e.currentTarget.value)}
      />
      <TextInput
        label="Email (optional)"
        description="For your receipt and updates on this project"
        type="email"
        placeholder="you@example.com"
        value={donorEmail}
        onChange={(e) => setDonorEmail(e.currentTarget.value)}
      />
      <Textarea
        label="Note to the trail crew (optional)"
        autosize
        minRows={2}
        maxLength={280}
        value={message}
        onChange={(e) => setMessage(e.currentTarget.value)}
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

      <Button size="lg" className="cta-donate" disabled={!amountValid} loading={submitting} onClick={submit}>
        {amountValid ? `Give ${formatCents(amountCents, { exact: true })}` : 'Choose an amount'}
      </Button>
      {amountValid && (
        <Text size="xs" c="dimmed" ta="center">
          {club?.shortName ?? 'The club'} receives {formatCents(clubGets, { exact: true })}.{' '}
          {feeBps / 100}% keeps Trailosaurus running.
        </Text>
      )}
      {amountValid && pointsFor(amountCents) > 0 && (
        <Text size="xs" c="dimmed" ta="center">
          {user?.emailVerified ? (
            `You'll earn ${formatPoints(pointsFor(amountCents))} for the Swag bag.`
          ) : (
            <>
              <Text span size="xs" component={Link} to="/account" c="forest.3">
                Sign in
              </Text>{' '}
              to earn {formatPoints(pointsFor(amountCents))} for the Swag bag.
            </>
          )}
        </Text>
      )}
    </Stack>
  )
}

function ThankYou({
  project: initialProject,
  amountCents,
  ringClosed,
  onClose,
}: {
  project: Project
  amountCents: number
  ringClosed: boolean
  onClose: () => void
}) {
  const { club, projects, trails } = useClubData()
  // Read live data so the rings animate up with the new donation.
  const project = projects.find((p) => p.id === initialProject.id) ?? initialProject
  const trail = trails.find((t) => t.id === project.trailId) ?? null
  const projectTotals = projectRing(project)
  const trailTotals = trail ? trailRing(trail, projects) : null
  const clubTotals = club ? clubRing(club) : null
  const ringsMoved = 1 + (trailTotals ? 1 : 0) + (clubTotals ? 1 : 0)
  const shareUrl = `${window.location.origin}/projects/${project.id}`

  async function share() {
    const text = `I just chipped in to "${project.title}". Help close the ring!`
    if (navigator.share) {
      await navigator.share({ title: project.title, text, url: shareUrl }).catch(() => undefined)
    } else {
      await navigator.clipboard.writeText(`${text} ${shareUrl}`)
    }
  }

  return (
    <Stack align="center" gap="md" py="md" style={{ position: 'relative' }}>
      <Confetti pieces={ringClosed ? 60 : 30} />
      {ringClosed ? (
        <div className="closed-moment">
          <div className="closed-kicker">Ring closed</div>
          <div className="closed-title num">100% funded</div>
          <div className="closed-sub">You closed the ring!</div>
        </div>
      ) : (
        <Title order={2} ta="center">
          Thank you!
        </Title>
      )}
      <Text ta="center" c="dimmed">
        Your {formatCents(amountCents, { exact: true })} moved {ringsMoved} rings
        {ringClosed ? ` and fully funded ${project.title}.` : '.'}
      </Text>
      <Rings
        size={180}
        thickness={16}
        rings={[
          { progress: ringProgress(projectTotals), color: RING_COLORS.project },
          ...(trailTotals ? [{ progress: ringProgress(trailTotals), color: RING_COLORS.trail }] : []),
          ...(clubTotals ? [{ progress: ringProgress(clubTotals), color: RING_COLORS.club }] : []),
        ]}
      />
      <RingLegend
        items={[
          { label: project.title, color: RING_COLORS.project, totals: projectTotals },
          ...(trail && trailTotals ? [{ label: trail.name, color: RING_COLORS.trail, totals: trailTotals }] : []),
          ...(club && clubTotals
            ? [{ label: `${club.shortName} ${club.goalYear} goal`, color: RING_COLORS.club, totals: clubTotals }]
            : []),
        ]}
      />
      <Group w="100%" grow>
        <Button variant="default" leftSection={<IconShare size={18} />} onClick={share}>
          Share
        </Button>
        <Button onClick={onClose}>Back to the map</Button>
      </Group>
    </Stack>
  )
}
