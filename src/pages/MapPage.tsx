import { ActionIcon, Badge, Button, Group, Image, Indicator, Paper, SimpleGrid, Stack, Text, Title, UnstyledButton } from '@mantine/core'
import { useMediaQuery, useViewportSize } from '@mantine/hooks'
import { IconArrowLeft, IconBike, IconCheck, IconHeartHandshake, IconRun, IconSettings, IconUserCircle, IconWalk } from '@tabler/icons-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { categoryIcon, CATEGORIES } from '../components/categories'
import { DonateModal } from '../components/DonateModal'
import { MembershipCard } from '../components/Membership'
import { MediaGallery, MediaThumb } from '../components/ProjectMedia'
import { RingLegend } from '../components/RingLegend'
import { RING_COLORS, Rings } from '../components/Rings'
import { TrailMap } from '../components/TrailMap'
import { useClubData } from '../lib/ClubDataContext'
import { pathBounds, pathLengthMiles } from '../lib/geo'
import { coverMedia } from '../lib/media'
import { formatCents, formatCentsShort } from '../lib/money'
import { affordableSwag, formatPoints, pointsBalance } from '../lib/points'
import {
  clubRing,
  clubSources,
  closeRingAmount,
  PRESET_AMOUNTS_CENTS,
  projectRing,
  projectsByUrgency,
  ringProgress,
  ringRemaining,
  trailRing,
} from '../lib/rings'
import type { Activity, Club, Project, Trail, TrailUpdate } from '../lib/types'

const ACTIVITY_ICONS: Record<Activity, typeof IconBike> = { bike: IconBike, run: IconRun, hike: IconWalk }

export default function MapPage() {
  const { club, trails, projects } = useClubData()
  const { trailId, projectId } = useParams()
  const navigate = useNavigate()
  const isMobile = useMediaQuery('(max-width: 48em)', undefined, { getInitialValueInEffect: false }) ?? false
  const { height } = useViewportSize()
  const [expanded, setExpanded] = useState(false)
  const [donating, setDonating] = useState<{ project: Project; amountCents: number | null } | null>(null)
  const [searchParams, setSearchParams] = useSearchParams()

  const project = projects.find((p) => p.id === projectId) ?? null
  const trail = trails.find((t) => t.id === (trailId ?? project?.trailId)) ?? null

  // Stripe Checkout returns with ?donated=, ?joined= or ?ordered=<session id>; the webhook records the payment.
  const returnedFromCheckout = (['donated', 'joined', 'ordered'] as const).find((k) => searchParams.has(k)) ?? null
  useEffect(() => {
    if (!returnedFromCheckout) return
    const id = setTimeout(() => setSearchParams({}, { replace: true }), 6000)
    return () => clearTimeout(id)
  }, [returnedFromCheckout, setSearchParams])

  const padding = useMemo(
    () =>
      isMobile
        ? { top: 60, left: 0, right: 0, bottom: Math.round(height * 0.42) }
        : { top: 60, left: 430, right: 60, bottom: 0 },
    [isMobile, height],
  )

  const allBounds = useMemo(() => pathBounds(trails.flatMap((t) => t.path)), [trails])

  if (!club) return null

  const select = (path: string) => {
    navigate(path)
    setExpanded(false)
  }

  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <TrailMap
        className="map-root"
        center={club.center}
        zoom={club.zoom}
        trails={trails}
        projects={projects}
        selectedTrailId={trail?.id ?? null}
        selectedProjectId={project?.id ?? null}
        onSelectTrail={(id) => select(`/trails/${id}`)}
        onSelectProject={(id) => select(`/projects/${id}`)}
        padding={padding}
        initialBounds={project || trailId ? null : allBounds}
      />

      <TopBar club={club} />

      <div className="panel" data-expanded={expanded}>
        <button
          type="button"
          className="panel-handle"
          onClick={() => setExpanded((e) => !e)}
          aria-label={expanded ? 'Collapse panel' : 'Expand panel'}
        >
          <span />
        </button>
        <div className="panel-scroll" key={project?.id ?? trail?.id ?? 'home'}>
          {returnedFromCheckout && (
            <Paper withBorder p="sm" radius="md" mb="md" bg="forest.9">
              <Text fw={700}>{CHECKOUT_RETURN[returnedFromCheckout].title}</Text>
              <Text size="sm" c="dimmed">
                {CHECKOUT_RETURN[returnedFromCheckout].body}
              </Text>
            </Paper>
          )}
          {project ? (
            <ProjectPanel
              project={project}
              trail={trail}
              onBack={() => select(trail ? `/trails/${trail.id}` : '/')}
              onGive={(amountCents) => setDonating({ project, amountCents })}
              onOpenProject={(id) => select(`/projects/${id}`)}
            />
          ) : trail ? (
            <TrailPanel trail={trail} onBack={() => select('/')} onOpenProject={(id) => select(`/projects/${id}`)} />
          ) : (
            <HomePanel
              onOpenProject={(id) => select(`/projects/${id}`)}
              onOpenTrail={(id) => select(`/trails/${id}`)}
            />
          )}
        </div>
      </div>

      {donating && (
        <DonateModal
          project={donating.project}
          initialAmountCents={donating.amountCents}
          onClose={() => setDonating(null)}
        />
      )}
    </div>
  )
}

const CHECKOUT_RETURN = {
  donated: { title: 'Thank you for chipping in!', body: 'Your gift will show up on the rings as soon as your payment clears.' },
  joined: { title: 'Thanks for joining!', body: 'Your membership starts as soon as your payment clears.' },
  ordered: { title: 'Thanks for your order!', body: 'Once your payment clears, it will be waiting at the pickup spot you chose.' },
}

function TopBar({ club }: { club: Club }) {
  const { isManager, user, supporter } = useAuth()
  const { swag } = useClubData()
  const canRedeem = affordableSwag(swag, pointsBalance(supporter)).length > 0
  const totals = clubRing(club)
  return (
    <div className="topbar">
      <Group gap={8} className="chip" wrap="nowrap" renderRoot={(props) => <Link to="/" {...props} />} style={{ textDecoration: 'none', color: 'inherit' }}>
        <img src="/logo.svg" alt="" width={34} height={34} style={{ display: 'block' }} />
        <div style={{ lineHeight: 1.05 }}>
          <div className="wordmark" style={{ fontSize: 17 }}>
            trailosaurus
          </div>
          <Text size="xs" c="dimmed" lh={1.1}>
            {club.shortName} · {formatCentsShort(totals.raisedCents)} of {formatCentsShort(totals.goalCents)}
          </Text>
        </div>
      </Group>
      <Group gap={8} wrap="nowrap" style={{ marginRight: 44 }}>
        {user && supporter ? (
          <Indicator color="#FB7423" size={14} offset={4} withBorder disabled={!canRedeem}>
            <Button
              component={Link}
              to="/account"
              radius="xl"
              size="md"
              variant="white"
              className="raised"
              leftSection={<IconUserCircle size={20} />}
              px="sm"
              aria-label={`${formatPoints(pointsBalance(supporter))}${canRedeem ? ', enough for swag' : ''}`}
            >
              {formatPoints(pointsBalance(supporter))}
            </Button>
          </Indicator>
        ) : (
          <ActionIcon component={Link} to="/account" size="xl" radius="xl" variant="white" aria-label="Your points" className="raised">
            <IconUserCircle size={22} />
          </ActionIcon>
        )}
        {isManager && (
          <ActionIcon component={Link} to="/admin" size="xl" radius="xl" variant="white" aria-label="Manage club" className="raised">
            <IconSettings size={22} />
          </ActionIcon>
        )}
      </Group>
    </div>
  )
}

function HomePanel({
  onOpenProject,
  onOpenTrail,
}: {
  onOpenProject: (id: string) => void
  onOpenTrail: (id: string) => void
}) {
  const { club, projects, trails, updates } = useClubData()
  if (!club) return null
  const totals = clubRing(club)
  const sources = clubSources(club)
  const urgent = projectsByUrgency(projects).slice(0, 5)
  const supporters = projects.reduce((sum, p) => sum + p.donorCount, 0)
  return (
    <Stack gap="lg">
      <div>
        <Title order={2} lh={1.1}>
          {club.name}
        </Title>
        <Text size="sm" c="dimmed">
          Chip in to build and fix the trails you ride, run and hike.
        </Text>
      </div>

      <Paper withBorder radius="lg" p="md">
        <Group wrap="nowrap" gap="md">
          <Rings size={104} thickness={14} rings={[{ progress: ringProgress(totals), color: RING_COLORS.club }]}>
            <Text fw={800} size="lg">
              {Math.round(ringProgress(totals) * 100)}%
            </Text>
          </Rings>
          <div>
            <Text size="xs" c="dimmed" tt="uppercase" fw={600}>
              {club.goalYear} club goal
            </Text>
            <Text fw={800} size="xl" lh={1.2} className="num">
              {formatCents(totals.raisedCents)}
            </Text>
            <Text size="sm" c="dimmed">
              of {formatCents(totals.goalCents)}
            </Text>
          </div>
        </Group>
        {(sources.membershipCents > 0 || sources.otherCents > 0) && (
          <Stack gap={2} mt="sm" className="num">
            <SourceLine label={`Trailosaurus · ${supporters.toLocaleString()} gifts`} cents={sources.trailosaurusCents} />
            {sources.membershipCents > 0 && <SourceLine label="Memberships" cents={sources.membershipCents} />}
            {sources.otherCents > 0 && <SourceLine label="Other fundraising" cents={sources.otherCents} />}
          </Stack>
        )}
      </Paper>

      {urgent.length > 0 && (
        <Stack gap="xs">
          <SectionTitle>Close a ring</SectionTitle>
          {urgent.map((p) => (
            <ProjectRow key={p.id} project={p} trail={trails.find((t) => t.id === p.trailId)} onClick={() => onOpenProject(p.id)} />
          ))}
        </Stack>
      )}

      <Stack gap="xs">
        <SectionTitle>Trails</SectionTitle>
        {trails.map((t) => (
          <TrailRow key={t.id} trail={t} projects={projects} onClick={() => onOpenTrail(t.id)} />
        ))}
      </Stack>

      <UpdatesList updates={updates.slice(0, 4)} projects={projects} onOpenProject={onOpenProject} />

      <MembershipCard club={club} />
    </Stack>
  )
}

function TrailPanel({
  trail,
  onBack,
  onOpenProject,
}: {
  trail: Trail
  onBack: () => void
  onOpenProject: (id: string) => void
}) {
  const { club, projects, updates } = useClubData()
  const trailProjects = projects.filter((p) => p.trailId === trail.id)
  const totals = trailRing(trail, projects)
  const clubTotals = club ? clubRing(club) : null
  const trailUpdates = updates.filter((u) => trailProjects.some((p) => p.id === u.projectId))
  const open = trailProjects.filter((p) => p.status === 'funding')
  const closed = trailProjects.filter((p) => p.status !== 'funding')
  return (
    <Stack gap="lg">
      <BackButton onClick={onBack} label="All trails" />
      <div>
        <Group gap={6} mb={4}>
          <Badge color={trail.status === 'planned' ? 'blaze' : 'forest'} variant="light">
            {trail.status === 'planned' ? 'Planned' : 'Open'}
          </Badge>
          <Text size="sm" c="dimmed">
            {pathLengthMiles(trail.path).toFixed(1)} mi
          </Text>
          {trail.activities.map((a) => {
            const Icon = ACTIVITY_ICONS[a]
            return Icon ? <Icon key={a} size={18} color="var(--mantine-color-dimmed)" aria-label={a} /> : null
          })}
        </Group>
        <Title order={2} lh={1.1}>
          {trail.name}
        </Title>
        <Text size="sm" mt={6}>
          {trail.description}
        </Text>
      </div>

      {totals.goalCents > 0 && (
        <Paper withBorder radius="lg" p="md">
          <Group wrap="nowrap" gap="md">
            <Rings
              size={110}
              thickness={13}
              rings={[
                { progress: ringProgress(totals), color: RING_COLORS.trail },
                ...(clubTotals ? [{ progress: ringProgress(clubTotals), color: RING_COLORS.club }] : []),
              ]}
            />
            <RingLegend
              items={[
                {
                  label: trail.status === 'planned' ? 'To build this trail' : 'Trail projects',
                  color: RING_COLORS.trail,
                  totals,
                },
                ...(club && clubTotals
                  ? [{ label: `${club.shortName} ${club.goalYear} goal`, color: RING_COLORS.club, totals: clubTotals }]
                  : []),
              ]}
            />
          </Group>
        </Paper>
      )}

      {open.length > 0 && (
        <Stack gap="xs">
          <SectionTitle>{trail.status === 'planned' ? 'Fund a piece of it' : 'Needs work'}</SectionTitle>
          {open.map((p) => (
            <ProjectRow key={p.id} project={p} onClick={() => onOpenProject(p.id)} />
          ))}
        </Stack>
      )}
      {closed.length > 0 && (
        <Stack gap="xs">
          <SectionTitle>Rings closed</SectionTitle>
          {closed.map((p) => (
            <ProjectRow key={p.id} project={p} onClick={() => onOpenProject(p.id)} />
          ))}
        </Stack>
      )}
      <UpdatesList updates={trailUpdates} projects={projects} onOpenProject={onOpenProject} />
    </Stack>
  )
}

function ProjectPanel({
  project,
  trail,
  onBack,
  onGive,
  onOpenProject,
}: {
  project: Project
  trail: Trail | null
  onBack: () => void
  onGive: (amountCents: number | null) => void
  onOpenProject: (id: string) => void
}) {
  const { club, projects, updates } = useClubData()
  const totals = projectRing(project)
  const trailTotals = trail ? trailRing(trail, projects) : null
  const clubTotals = club ? clubRing(club) : null
  const remaining = ringRemaining(totals)
  const closeAmount = closeRingAmount(project)
  const funding = project.status === 'funding'
  const next = projectsByUrgency(projects).find((p) => p.id !== project.id)
  const Icon = categoryIcon(project.category)
  const projectUpdates = updates.filter((u) => u.projectId === project.id)

  return (
    <Stack gap="lg">
      <BackButton onClick={onBack} label={trail ? trail.name : 'Map'} />
      {project.media.length > 0 && (
        <MediaGallery key={project.id} media={project.media} initialStage={project.status === 'complete' ? 'done' : 'plan'} />
      )}
      <div>
        <Group gap={6} mb={4}>
          <Badge variant="light" color="gray" leftSection={<Icon size={14} />}>
            {CATEGORIES[project.category]?.label ?? 'Project'}
          </Badge>
          {project.status === 'funded' && <Badge color="forest">Funded</Badge>}
          {project.status === 'complete' && <Badge color="forest">Complete</Badge>}
        </Group>
        <Title order={2} lh={1.1}>
          {project.title}
        </Title>
        {project.summary && (
          <Text size="sm" c="dimmed" mt={4}>
            {project.summary}
          </Text>
        )}
      </div>

      <Paper withBorder radius="lg" p="md">
        <Group wrap="nowrap" gap="md">
          <Rings
            size={124}
            thickness={13}
            gap={3}
            rings={[
              { progress: ringProgress(totals), color: RING_COLORS.project },
              ...(trailTotals ? [{ progress: ringProgress(trailTotals), color: RING_COLORS.trail }] : []),
              ...(clubTotals ? [{ progress: ringProgress(clubTotals), color: RING_COLORS.club }] : []),
            ]}
          />
          <RingLegend
            items={[
              { label: 'This project', color: RING_COLORS.project, totals },
              ...(trail && trailTotals ? [{ label: trail.name, color: RING_COLORS.trail, totals: trailTotals }] : []),
              ...(club && clubTotals
                ? [{ label: `${club.shortName} ${club.goalYear}`, color: RING_COLORS.club, totals: clubTotals }]
                : []),
            ]}
          />
        </Group>
        <Text size="sm" mt="sm" fw={600}>
          {funding ? `${formatCents(remaining)} to go` : 'Ring closed!'}
          <Text span c="dimmed" fw={400}>
            {' '}
            · {project.donorCount.toLocaleString()} {project.donorCount === 1 ? 'gift' : 'gifts'}
          </Text>
        </Text>
      </Paper>

      {funding ? (
        <Stack gap="xs">
          {closeAmount && (
            <Button size="lg" className="cta-donate" leftSection={<IconCheck size={20} />} onClick={() => onGive(closeAmount)}>
              Close the ring · {formatCents(closeAmount, { exact: true })}
            </Button>
          )}
          <SimpleGrid cols={4} spacing="xs">
            {PRESET_AMOUNTS_CENTS.map((cents) => (
              <Button key={cents} variant="default" className="amount" size="md" px={0} onClick={() => onGive(cents)}>
                {formatCents(cents)}
              </Button>
            ))}
          </SimpleGrid>
          <Button variant="default" leftSection={<IconHeartHandshake size={18} />} onClick={() => onGive(null)}>
            Any amount
          </Button>
        </Stack>
      ) : (
        next && (
          <Button variant="light" onClick={() => onOpenProject(next.id)}>
            Close another ring: {next.title}
          </Button>
        )
      )}

      {project.description && <Text size="sm">{project.description}</Text>}
      <UpdatesList updates={projectUpdates} projects={projects} />
    </Stack>
  )
}

function ProjectRow({ project, trail, onClick }: { project: Project; trail?: Trail; onClick: () => void }) {
  const totals = projectRing(project)
  const done = project.status !== 'funding'
  const cover = coverMedia(project)
  return (
    <UnstyledButton onClick={onClick}>
      <Paper withBorder radius="md" p="sm" className="tap-card">
        <Group wrap="nowrap" gap="sm">
          <Rings
            size={46}
            thickness={7}
            rings={[{ progress: ringProgress(totals), color: done ? RING_COLORS.trail : RING_COLORS.project }]}
          >
            <Text size="10px" fw={800}>
              {Math.round(ringProgress(totals) * 100)}%
            </Text>
          </Rings>
          <div style={{ minWidth: 0, flex: 1 }}>
            <Text fw={700} size="sm" truncate>
              {project.title}
            </Text>
            <Text size="xs" c="dimmed" truncate>
              {done
                ? `Funded by ${project.donorCount} gifts`
                : `${formatCents(ringRemaining(totals))} to go${trail ? ` · ${trail.name}` : ''}`}
            </Text>
          </div>
          {cover && <MediaThumb item={cover} size={52} />}
        </Group>
      </Paper>
    </UnstyledButton>
  )
}

function TrailRow({ trail, projects, onClick }: { trail: Trail; projects: Project[]; onClick: () => void }) {
  const totals = trailRing(trail, projects)
  return (
    <UnstyledButton onClick={onClick}>
      <Paper withBorder radius="md" p="sm" className="tap-card">
        <Group wrap="nowrap" gap="sm">
          <svg width={28} height={10} aria-hidden style={{ flex: 'none' }}>
            <line x1={2} y1={5} x2={26} y2={5} stroke="#EFE5DB" strokeWidth={7} strokeLinecap="round" />
            <line
              x1={2}
              y1={5}
              x2={26}
              y2={5}
              stroke={trail.color}
              strokeWidth={4}
              strokeLinecap="round"
              strokeDasharray={trail.status === 'planned' ? '5 4' : undefined}
            />
          </svg>
          <div style={{ minWidth: 0, flex: 1 }}>
            <Text fw={700} size="sm" truncate>
              {trail.name}
            </Text>
            <Text size="xs" c="dimmed">
              {trail.status === 'planned' ? 'Planned' : 'Open'} · {pathLengthMiles(trail.path).toFixed(1)} mi
              {totals.goalCents > 0 && ` · ${formatCentsShort(totals.raisedCents)} of ${formatCentsShort(totals.goalCents)}`}
            </Text>
          </div>
          {totals.goalCents > 0 && (
            <Rings size={30} thickness={5} gap={0} rings={[{ progress: ringProgress(totals), color: RING_COLORS.trail }]} />
          )}
        </Group>
      </Paper>
    </UnstyledButton>
  )
}

function UpdatesList({
  updates,
  projects,
  onOpenProject,
}: {
  updates: TrailUpdate[]
  projects: Project[]
  onOpenProject?: (id: string) => void
}) {
  if (updates.length === 0) return null
  return (
    <Stack gap="xs">
      <SectionTitle>Trail news</SectionTitle>
      {updates.map((u) => {
        const project = projects.find((p) => p.id === u.projectId)
        return (
          <Paper key={u.id} withBorder radius="md" p="sm">
            {u.photoUrl && <Image src={u.photoUrl} radius="sm" h={140} mb="xs" alt="" loading="lazy" />}
            <Text size="xs" c="dimmed">
              {new Date(u.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
              {project && onOpenProject && (
                <>
                  {' · '}
                  <Text span size="xs" c="forest.3" style={{ cursor: 'pointer' }} onClick={() => onOpenProject(project.id)}>
                    {project.title}
                  </Text>
                </>
              )}
            </Text>
            <Text fw={700} size="sm">
              {u.title}
            </Text>
            <Text size="sm">{u.body}</Text>
          </Paper>
        )
      })}
    </Stack>
  )
}

function SectionTitle({ children }: { children: string }) {
  return (
    <Text size="xs" fw={700} tt="uppercase" c="dimmed" style={{ letterSpacing: '0.06em' }}>
      {children}
    </Text>
  )
}

function BackButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <Button variant="subtle" color="gray" size="compact-sm" leftSection={<IconArrowLeft size={16} />} onClick={onClick} style={{ alignSelf: 'flex-start' }}>
      {label}
    </Button>
  )
}

function SourceLine({ label, cents }: { label: string; cents: number }) {
  return (
    <Group justify="space-between" gap="xs" wrap="nowrap">
      <Text size="xs" c="dimmed" truncate>
        {label}
      </Text>
      <Text size="xs" fw={700}>
        {formatCents(cents)}
      </Text>
    </Group>
  )
}
