import { Alert, Badge, Button, Center, Container, Group, Loader, NumberInput, Paper, Stack, Table, Tabs, Text, TextInput, Title, UnstyledButton } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconArrowLeft, IconPlus } from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import { RING_COLORS, Rings } from '../../components/Rings'
import { useClubData } from '../../lib/ClubDataContext'
import { connectStripe, saveClubSettings, saveOtherFunds, subscribeDonations } from '../../lib/data'
import { useEmulators } from '../../lib/firebase'
import { pathLengthMiles } from '../../lib/geo'
import { formatCents } from '../../lib/money'
import { clubRing, clubSources, projectRing, ringProgress, trailRing } from '../../lib/rings'
import type { Club, Donation, Project, Trail, TrailUpdate } from '../../lib/types'
import { MembersTab } from './MembersTab'
import { ProjectFormModal } from './ProjectFormModal'
import { TrailFormModal } from './TrailFormModal'
import { UpdateFormModal } from './UpdateFormModal'

export default function AdminPage() {
  const { user, loading, isManager, signOut } = useAuth()
  const { club } = useClubData()
  const [searchParams] = useSearchParams()
  if (loading) {
    return (
      <Center h="100dvh">
        <Loader />
      </Center>
    )
  }
  if (!user || !isManager) return <Navigate to="/sign-in" replace />
  if (!club) return null

  return (
    <Container size="md" py="md">
      <Group justify="space-between" mb="md">
        <Group gap="xs">
          <Button component={Link} to="/" variant="subtle" color="gray" leftSection={<IconArrowLeft size={16} />} px={6}>
            Map
          </Button>
          <img src="/logo.svg" alt="" width={36} height={36} />
          <div>
            <div className="wordmark" style={{ fontSize: 15 }}>
              trailosaurus
            </div>
            <Title order={3} lh={1}>
              Manage {club.shortName}
            </Title>
          </div>
        </Group>
        <Button variant="subtle" color="gray" size="xs" onClick={signOut}>
          Sign out
        </Button>
      </Group>
      <Tabs defaultValue={searchParams.has('stripe') ? 'money' : 'projects'} keepMounted={false}>
        <Tabs.List mb="md">
          <Tabs.Tab value="projects">Projects</Tabs.Tab>
          <Tabs.Tab value="trails">Trails</Tabs.Tab>
          <Tabs.Tab value="news">News</Tabs.Tab>
          <Tabs.Tab value="members">Members</Tabs.Tab>
          <Tabs.Tab value="money">Money</Tabs.Tab>
          <Tabs.Tab value="club">Club</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="projects">
          <ProjectsTab />
        </Tabs.Panel>
        <Tabs.Panel value="trails">
          <TrailsTab />
        </Tabs.Panel>
        <Tabs.Panel value="news">
          <NewsTab />
        </Tabs.Panel>
        <Tabs.Panel value="members">
          <MembersTab club={club} />
        </Tabs.Panel>
        <Tabs.Panel value="money">
          <MoneyTab club={club} />
        </Tabs.Panel>
        <Tabs.Panel value="club">
          <ClubTab club={club} />
        </Tabs.Panel>
      </Tabs>
    </Container>
  )
}

function ProjectsTab() {
  const { projects, trails } = useClubData()
  const [editing, setEditing] = useState<Project | null | 'new'>(null)
  return (
    <Stack gap="xs">
      <Group justify="space-between">
        <Text size="sm" c="dimmed">
          Tap a project to edit it.
        </Text>
        <Button leftSection={<IconPlus size={16} />} onClick={() => setEditing('new')}>
          New project
        </Button>
      </Group>
      {projects.map((p) => {
        const totals = projectRing(p)
        return (
          <UnstyledButton key={p.id} onClick={() => setEditing(p)}>
            <Paper withBorder p="sm" radius="md" className="tap-card">
              <Group wrap="nowrap">
                <Rings size={40} thickness={6} rings={[{ progress: ringProgress(totals), color: RING_COLORS.project }]} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Text fw={700} size="sm" truncate>
                    {p.title}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {formatCents(p.raisedCents)} of {formatCents(p.costCents)} · {trails.find((t) => t.id === p.trailId)?.name ?? 'No trail'}
                  </Text>
                </div>
                <StatusBadge status={p.status} />
              </Group>
            </Paper>
          </UnstyledButton>
        )
      })}
      {editing && <ProjectFormModal project={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </Stack>
  )
}

function StatusBadge({ status }: { status: Project['status'] }) {
  if (status === 'funding') return <Badge variant="light" color="blaze">Raising</Badge>
  return <Badge variant="light" color="forest">{status === 'funded' ? 'Funded' : 'Complete'}</Badge>
}

function TrailsTab() {
  const { trails, projects } = useClubData()
  const [editing, setEditing] = useState<Trail | null | 'new'>(null)
  return (
    <Stack gap="xs">
      <Group justify="space-between">
        <Text size="sm" c="dimmed">
          Open trails show solid; planned trails show dashed.
        </Text>
        <Button leftSection={<IconPlus size={16} />} onClick={() => setEditing('new')}>
          New trail
        </Button>
      </Group>
      {trails.map((t) => {
        const totals = trailRing(t, projects)
        return (
          <UnstyledButton key={t.id} onClick={() => setEditing(t)}>
            <Paper withBorder p="sm" radius="md" className="tap-card">
              <Group wrap="nowrap">
                <span style={{ width: 14, height: 14, borderRadius: 7, background: t.color, flex: 'none', boxShadow: '0 0 0 2px #EFE5DB' }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Text fw={700} size="sm" truncate>
                    {t.name}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {pathLengthMiles(t.path).toFixed(1)} mi
                    {totals.goalCents > 0 && ` · ${formatCents(totals.raisedCents)} of ${formatCents(totals.goalCents)}`}
                  </Text>
                </div>
                <Badge variant="light" color={t.status === 'planned' ? 'blaze' : 'forest'}>
                  {t.status}
                </Badge>
              </Group>
            </Paper>
          </UnstyledButton>
        )
      })}
      {editing && <TrailFormModal trail={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </Stack>
  )
}

function NewsTab() {
  const { updates, projects } = useClubData()
  const [editing, setEditing] = useState<TrailUpdate | null | 'new'>(null)
  return (
    <Stack gap="xs">
      <Group justify="space-between">
        <Text size="sm" c="dimmed">
          Posts show on the map and on their project.
        </Text>
        <Button leftSection={<IconPlus size={16} />} onClick={() => setEditing('new')}>
          New post
        </Button>
      </Group>
      {updates.map((u) => (
        <UnstyledButton key={u.id} onClick={() => setEditing(u)}>
          <Paper withBorder p="sm" radius="md" className="tap-card">
            <Text size="xs" c="dimmed">
              {new Date(u.createdAt).toLocaleDateString()} · {projects.find((p) => p.id === u.projectId)?.title ?? 'Whole club'}
            </Text>
            <Text fw={700} size="sm">
              {u.title}
            </Text>
          </Paper>
        </UnstyledButton>
      ))}
      {editing && <UpdateFormModal update={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </Stack>
  )
}

function MoneyTab({ club }: { club: Club }) {
  const { clubId, projects } = useClubData()
  const [donations, setDonations] = useState<Donation[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [connecting, setConnecting] = useState(false)
  const [params, setParams] = useSearchParams()
  const stripeReturn = params.get('stripe')

  useEffect(() => subscribeDonations(clubId, setDonations, (err) => setError(err.message)), [clubId])

  // Back from Stripe onboarding: re-check the account (and resume onboarding if its link expired).
  useEffect(() => {
    if (!stripeReturn) return
    setParams({}, { replace: true })
    void connect(stripeReturn === 'refresh')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stripeReturn])

  const totals = clubRing(club)
  const fees = (donations ?? []).reduce((s, d) => s + d.feeCents, 0)

  async function connect(redirect = true) {
    setConnecting(true)
    try {
      const result = await connectStripe(clubId)
      if (!result.url) notifications.show({ message: 'Stripe is connected.', color: 'forest' })
      else if (redirect) window.location.assign(result.url)
      else notifications.show({ message: 'Stripe still needs a few details before donations can start.' })
    } catch (err) {
      notifications.show({ message: err instanceof Error ? err.message : 'Could not reach Stripe', color: 'red' })
    } finally {
      setConnecting(false)
    }
  }

  return (
    <Stack>
      <Paper withBorder p="md" radius="md">
        <Group justify="space-between" align="flex-start">
          <div>
            <Text fw={700}>Payouts</Text>
            <Text size="sm" c="dimmed">
              {club.stripeChargesEnabled
                ? 'Stripe is connected. Donations pay out to the club automatically.'
                : useEmulators
                  ? 'Demo mode: donations are recorded without charging a card.'
                  : 'Connect Stripe so donations can pay out to the club.'}
            </Text>
            <Text size="xs" c="dimmed" mt={4}>
              Platform fee: {club.platformFeeBps / 100}% per donation
            </Text>
          </div>
          {!club.stripeChargesEnabled && (
            <Button variant="default" onClick={() => connect()} loading={connecting}>
              Connect Stripe
            </Button>
          )}
        </Group>
      </Paper>
      <Text size="sm">
        {club.goalYear}: <b>{formatCents(clubSources(club).trailosaurusCents)}</b> raised on Trailosaurus,{' '}
        {formatCents(totals.raisedCents)} of {formatCents(totals.goalCents)} with memberships and other. Fees on the
        last {donations?.length ?? 0} gifts: {formatCents(fees, { exact: true })}.
      </Text>
      {error && <Alert color="red">{error}</Alert>}
      {donations === null ? (
        <Loader size="sm" />
      ) : donations.length === 0 ? (
        <Text size="sm" c="dimmed">
          No gifts recorded yet. Seeded totals don’t include individual gifts.
        </Text>
      ) : (
        <Table.ScrollContainer minWidth={560}>
          <Table striped>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Date</Table.Th>
                <Table.Th>Project</Table.Th>
                <Table.Th>Amount</Table.Th>
                <Table.Th>Fee</Table.Th>
                <Table.Th>Donor</Table.Th>
                <Table.Th>Note</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {donations.map((d) => (
                <Table.Tr key={d.id}>
                  <Table.Td>{new Date(d.createdAt).toLocaleDateString()}</Table.Td>
                  <Table.Td>{projects.find((p) => p.id === d.projectId)?.title ?? d.projectId}</Table.Td>
                  <Table.Td>{formatCents(d.amountCents, { exact: true })}</Table.Td>
                  <Table.Td>{formatCents(d.feeCents, { exact: true })}</Table.Td>
                  <Table.Td>
                    {d.donorName || 'Anonymous'}
                    {d.donorEmail && (
                      <Text size="xs" c="dimmed">
                        {d.donorEmail}
                      </Text>
                    )}
                  </Table.Td>
                  <Table.Td>{d.message}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      )}
    </Stack>
  )
}

function ClubTab({ club }: { club: Club }) {
  const { clubId } = useClubData()
  const [name, setName] = useState(club.name)
  const [shortName, setShortName] = useState(club.shortName)
  const [website, setWebsite] = useState(club.website)
  const [goalYear, setGoalYear] = useState<number | string>(club.goalYear)
  const [goal, setGoal] = useState<number | string>(club.yearlyGoalCents / 100)
  const year = Math.trunc(Number(goalYear)) || club.goalYear
  const entered = club.otherFundsByYear[String(year)]
  const [funds, setFunds] = useState<Record<string, { membership: number | string; other: number | string }>>({})
  const yearFunds = funds[year] ?? {
    membership: (entered?.membershipCents ?? 0) / 100,
    other: (entered?.otherCents ?? 0) / 100,
  }
  const setYearFunds = (patch: Partial<typeof yearFunds>) => setFunds((f) => ({ ...f, [year]: { ...yearFunds, ...patch } }))
  const [saving, setSaving] = useState(false)

  async function save() {
    setSaving(true)
    try {
      await saveClubSettings(clubId, {
        name: name.trim(),
        shortName: shortName.trim(),
        website: website.trim(),
        goalYear: year,
        yearlyGoalCents: Math.round((Number(goal) || 0) * 100),
        center: club.center,
        zoom: club.zoom,
      })
      // Save every year the manager edited, not only the one showing.
      for (const [y, f] of Object.entries<typeof yearFunds>({ ...funds, [year]: yearFunds }))
        await saveOtherFunds(clubId, Number(y), {
          membershipCents: Math.round((Number(f.membership) || 0) * 100),
          otherCents: Math.round((Number(f.other) || 0) * 100),
        })
      setFunds({})
      notifications.show({ message: 'Club saved', color: 'forest' })
    } catch (err) {
      notifications.show({ message: err instanceof Error ? err.message : 'Save failed', color: 'red' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Stack maw={480}>
      <TextInput label="Club name" value={name} onChange={(e) => setName(e.currentTarget.value)} />
      <TextInput label="Short name" value={shortName} onChange={(e) => setShortName(e.currentTarget.value)} />
      <TextInput label="Website" value={website} onChange={(e) => setWebsite(e.currentTarget.value)} />
      <Group grow>
        <NumberInput label="Goal year" value={goalYear} onChange={setGoalYear} min={2020} max={2100} decimalScale={0} />
        <NumberInput label="Yearly goal" prefix="$" thousandSeparator="," value={goal} onChange={setGoal} min={0} />
      </Group>
      <div>
        <Text size="sm" fw={600}>
          Raised outside Trailosaurus in {year}
        </Text>
        <Text size="xs" c="dimmed">
          Membership sales, events, grants and sponsors. They count toward the club ring along with Trailosaurus gifts, and no fee is taken on them.
        </Text>
      </div>
      <Group grow>
        <NumberInput
          label="Memberships"
          prefix="$"
          thousandSeparator=","
          min={0}
          value={yearFunds.membership}
          onChange={(v) => setYearFunds({ membership: v })}
        />
        <NumberInput
          label="Other fundraising"
          prefix="$"
          thousandSeparator=","
          min={0}
          value={yearFunds.other}
          onChange={(v) => setYearFunds({ other: v })}
        />
      </Group>
      <Button onClick={save} loading={saving} style={{ alignSelf: 'flex-start' }}>
        Save club
      </Button>
    </Stack>
  )
}
