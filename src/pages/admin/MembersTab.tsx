import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Group,
  Loader,
  NumberInput,
  Paper,
  SegmentedControl,
  Stack,
  Table,
  Text,
  TextInput,
  Textarea,
  Title,
} from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconDownload, IconPlus, IconTrash } from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import { useClubData } from '../../lib/ClubDataContext'
import { saveMembershipSettings, saveOtherFunds, subscribeMembers } from '../../lib/data'
import { formatCents, MAX_DONATION_CENTS, MIN_DONATION_CENTS } from '../../lib/money'
import { memberStatus, membersCsv, newTierId, type MemberStatus } from '../../lib/membership'
import type { Club, Member, MembershipMode, MembershipTier } from '../../lib/types'

const MAX_TIERS = 6
const STATUS_BADGE: Record<MemberStatus, { label: string; color: string }> = {
  active: { label: 'Active', color: 'forest' },
  expiring: { label: 'Renew soon', color: 'blaze' },
  expired: { label: 'Expired', color: 'gray' },
}

interface TierDraft extends Omit<MembershipTier, 'priceCents'> {
  price: number | string
}

// Same parse as the public card, so a saved link always shows there.
const isWebUrl = (url: string) => {
  const s = url.trim()
  if (!/^https?:\/\/[^\s/]+\.[^\s]+$/.test(s)) return false
  try {
    return ['http:', 'https:'].includes(new URL(s).protocol)
  } catch {
    return false
  }
}

export function MembersTab({ club }: { club: Club }) {
  const { clubId } = useClubData()
  const [members, setMembers] = useState<Member[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => subscribeMembers(clubId, setMembers, (err) => setError(err.message)), [clubId])

  return (
    <Stack gap="xl">
      <MembershipSettingsForm club={club} />
      {error && <Alert color="red">{error}</Alert>}
      {members === null ? (
        !error && <Loader size="sm" />
      ) : (
        (members.length > 0 || club.membership.mode === 'trailosaurus') && <MemberList club={club} members={members} />
      )}
    </Stack>
  )
}

function MembershipSettingsForm({ club }: { club: Club }) {
  const { clubId } = useClubData()
  const saved = club.membership
  const [mode, setMode] = useState<MembershipMode>(saved.mode)
  const [externalUrl, setExternalUrl] = useState(saved.externalUrl)
  const [pitch, setPitch] = useState(saved.pitch)
  const [tiers, setTiers] = useState<TierDraft[]>(saved.tiers.map(({ priceCents, ...t }) => ({ ...t, price: priceCents / 100 })))
  const [soldElsewhere, setSoldElsewhere] = useState<number | string>(
    (club.otherFundsByYear[String(club.goalYear)]?.membershipCents ?? 0) / 100,
  )
  const [saving, setSaving] = useState(false)

  const urlError = mode === 'external' && !isWebUrl(externalUrl) ? 'Enter the full address, starting with https://' : null
  const cleanTiers = tiers
    .map((t) => ({ id: t.id, name: t.name.trim(), description: t.description.trim(), priceCents: Math.round((Number(t.price) || 0) * 100) }))
    .filter((t) => t.name)
  const tierError =
    mode === 'trailosaurus' && cleanTiers.length === 0
      ? 'Add at least one membership with a name.'
      : cleanTiers.some((t) => t.priceCents < MIN_DONATION_CENTS || t.priceCents > MAX_DONATION_CENTS)
        ? 'Each membership must cost from $1 to $10,000.'
        : null

  const patchTier = (id: string, patch: Partial<TierDraft>) => setTiers((ts) => ts.map((t) => (t.id === id ? { ...t, ...patch } : t)))

  async function save() {
    if (urlError || tierError) return
    setSaving(true)
    try {
      await saveMembershipSettings(clubId, { mode, externalUrl: externalUrl.trim(), pitch: pitch.trim(), tiers: cleanTiers })
      if (mode !== 'trailosaurus')
        await saveOtherFunds(clubId, club.goalYear, { membershipCents: Math.round((Number(soldElsewhere) || 0) * 100) })
      notifications.show({ message: 'Membership settings saved', color: 'forest' })
    } catch (err) {
      notifications.show({ message: err instanceof Error ? err.message : 'Save failed', color: 'red' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Stack maw={560}>
      <div>
        <Title order={4}>Memberships</Title>
        <Text size="sm" c="dimmed">
          A “Become a member” card shows at the bottom of the map panel.
        </Text>
      </div>
      <SegmentedControl
        value={mode}
        onChange={(v) => setMode(v as MembershipMode)}
        data={[
          { value: 'trailosaurus', label: 'Sell on Trailosaurus' },
          { value: 'external', label: 'Our own site' },
          { value: 'off', label: 'Hide' },
        ]}
      />
      {mode === 'trailosaurus' && !club.stripeChargesEnabled && (
        <Alert color="yellow" variant="light">
          Connect Stripe on the Money tab before the Join button appears on the map.
        </Alert>
      )}
      {mode === 'trailosaurus' && (
        <Text size="sm" c="dimmed">
          Members pay by card here. You get the member list with renewal dates, and every membership counts toward the
          club ring automatically. The {club.platformFeeBps / 100}% platform fee applies.
        </Text>
      )}
      {mode === 'external' && (
        <>
          <Paper withBorder p="sm" radius="md">
            <Text size="sm">
              Selling memberships on Trailosaurus puts the member list and renewal dates here and counts each one toward
              the club ring automatically. You can switch any time.
            </Text>
          </Paper>
          <TextInput
            label="Membership page"
            placeholder="https://yourclub.org/join"
            value={externalUrl}
            onChange={(e) => setExternalUrl(e.currentTarget.value)}
            error={externalUrl && urlError}
          />
        </>
      )}
      {mode !== 'trailosaurus' && (
        <NumberInput
          label={`Memberships sold through your own system in ${club.goalYear}`}
          description="Counts toward the club ring. No fee is taken on it."
          prefix="$"
          thousandSeparator=","
          min={0}
          value={soldElsewhere}
          onChange={setSoldElsewhere}
        />
      )}
      {mode !== 'off' && (
        <Textarea
          label="Why join?"
          placeholder={`Members keep ${club.shortName} building and fixing trails all year.`}
          autosize
          minRows={2}
          maxLength={400}
          value={pitch}
          onChange={(e) => setPitch(e.currentTarget.value)}
        />
      )}
      {mode === 'trailosaurus' && (
        <Stack gap="xs">
          <Text size="sm" fw={600}>
            Memberships (one year each)
          </Text>
          {tiers.map((t) => (
            <Paper key={t.id} withBorder p="sm" radius="md">
              <Group align="flex-end" wrap="nowrap" gap="xs">
                <TextInput label="Name" placeholder="Individual" style={{ flex: 2 }} value={t.name} onChange={(e) => patchTier(t.id, { name: e.currentTarget.value })} />
                <NumberInput label="Price" prefix="$" min={1} decimalScale={2} style={{ flex: 1 }} value={t.price} onChange={(v) => patchTier(t.id, { price: v })} />
                <ActionIcon variant="subtle" color="gray" size="lg" aria-label={`Remove ${t.name || 'membership'}`} onClick={() => setTiers((ts) => ts.filter((x) => x.id !== t.id))}>
                  <IconTrash size={18} />
                </ActionIcon>
              </Group>
              <TextInput mt="xs" placeholder="What's included (optional)" value={t.description} onChange={(e) => patchTier(t.id, { description: e.currentTarget.value })} />
            </Paper>
          ))}
          {tiers.length < MAX_TIERS && (
            <Button
              variant="default"
              leftSection={<IconPlus size={16} />}
              style={{ alignSelf: 'flex-start' }}
              onClick={() => setTiers((ts) => [...ts, { id: newTierId(), name: '', price: 35, description: '' }])}
            >
              Add membership
            </Button>
          )}
        </Stack>
      )}
      {tierError && tiers.length > 0 && (
        <Text size="sm" c="red.4">
          {tierError}
        </Text>
      )}
      <Button onClick={save} loading={saving} disabled={!!urlError || !!tierError} style={{ alignSelf: 'flex-start' }}>
        Save memberships
      </Button>
    </Stack>
  )
}

function MemberList({ club, members }: { club: Club; members: Member[] }) {
  const now = Date.now()
  const counts = members.reduce<Record<MemberStatus, number>>(
    (acc, m) => ({ ...acc, [memberStatus(m, now)]: acc[memberStatus(m, now)] + 1 }),
    { active: 0, expiring: 0, expired: 0 },
  )

  function exportCsv() {
    const url = URL.createObjectURL(new Blob([membersCsv(members, now)], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${club.shortName.toLowerCase().replace(/\W+/g, '-')}-members.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <Stack gap="sm">
      <Group justify="space-between">
        <div>
          <Title order={4}>Members</Title>
          <Text size="sm" c="dimmed">
            {counts.active} active · {counts.expiring} renew within 30 days · {counts.expired} expired
          </Text>
        </div>
        <Button variant="default" leftSection={<IconDownload size={16} />} onClick={exportCsv} disabled={!members.length}>
          Export CSV
        </Button>
      </Group>
      {members.length === 0 ? (
        <Text size="sm" c="dimmed">
          No members yet.
        </Text>
      ) : (
        <Table.ScrollContainer minWidth={560}>
          <Table striped>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Member</Table.Th>
                <Table.Th>Membership</Table.Th>
                <Table.Th>Paid</Table.Th>
                <Table.Th>Expires</Table.Th>
                <Table.Th>Status</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {members.toSorted((a, b) => a.expiresAt - b.expiresAt).map((m) => {
                const badge = STATUS_BADGE[memberStatus(m, now)]
                return (
                  <Table.Tr key={m.id}>
                    <Table.Td>
                      {m.name}
                      <Text size="xs" c="dimmed">
                        {m.email}
                      </Text>
                    </Table.Td>
                    <Table.Td>{m.tierName}</Table.Td>
                    <Table.Td>{formatCents(m.amountCents, { exact: true })}</Table.Td>
                    <Table.Td>{new Date(m.expiresAt).toLocaleDateString()}</Table.Td>
                    <Table.Td>
                      <Badge color={badge.color} variant="light">
                        {badge.label}
                      </Badge>
                    </Table.Td>
                  </Table.Tr>
                )
              })}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      )}
    </Stack>
  )
}
