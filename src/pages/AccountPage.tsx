import {
  Alert,
  Badge,
  Button,
  Center,
  Container,
  Divider,
  Group,
  Loader,
  Paper,
  Stack,
  Tabs,
  Text,
  TextInput,
  Title,
} from '@mantine/core'
import { IconArrowLeft, IconBrandGoogle, IconMail } from '@tabler/icons-react'
import {
  isSignInWithEmailLink,
  sendSignInLinkToEmail,
  signInWithEmailAndPassword,
  signInWithEmailLink,
  signInWithPopup,
} from 'firebase/auth'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { RING_COLORS, Rings } from '../components/Rings'
import { SwagBag } from '../components/Swag'
import { useClubData } from '../lib/ClubDataContext'
import { subscribeMyActivity, type MyActivity } from '../lib/data'
import { auth, googleProvider, useEmulators } from '../lib/firebase'
import { formatCents } from '../lib/money'
import { affordableSwag, formatPoints, pointsBalance, pointsFor } from '../lib/points'

const EMAIL_KEY = 'trailosaurus.signInEmail'
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function AccountPage() {
  const { user, loading } = useAuth()
  const { club } = useClubData()
  return (
    <Container size="xs" py="md">
      <Group justify="space-between" mb="md">
        <Button component={Link} to="/" variant="subtle" color="gray" leftSection={<IconArrowLeft size={16} />} px={6}>
          Map
        </Button>
        <img src="/logo.svg" alt="" width={36} height={36} />
      </Group>
      {loading ? (
        <Center py="xl">
          <Loader />
        </Center>
      ) : user ? (
        <Profile />
      ) : (
        <Stack gap="lg">
          <SignIn />
          {club && (
            <Stack gap="xs">
              <SectionLabel>Swag bag</SectionLabel>
              <SwagBag club={club} />
            </Stack>
          )}
        </Stack>
      )}
    </Container>
  )
}

function SignIn() {
  const { club } = useClubData()
  const [email, setEmail] = useState(() => localStorage.getItem(EMAIL_KEY) ?? '')
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [demoLink, setDemoLink] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const returningWithLink = isSignInWithEmailLink(auth, window.location.href)

  async function run(fn: () => Promise<unknown>) {
    setError(null)
    setBusy(true)
    try {
      await fn()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed')
    } finally {
      setBusy(false)
    }
  }

  async function sendLink() {
    const address = email.trim()
    await sendSignInLinkToEmail(auth, address, {
      url: `${window.location.origin}/account`,
      handleCodeInApp: true,
    })
    localStorage.setItem(EMAIL_KEY, address)
    setSentTo(address)
    if (useEmulators) setDemoLink(await emulatorSignInLink(address))
  }

  async function finishLink(link = window.location.href) {
    await signInWithEmailLink(auth, email.trim(), link)
    localStorage.removeItem(EMAIL_KEY)
    window.history.replaceState(null, '', '/account')
  }

  return (
    <Paper withBorder radius="lg" p="xl">
      <Stack>
        <div>
          <Title order={3}>Earn points for giving</Title>
          <Text size="sm" c="dimmed">
            Every $1 you give to {club?.shortName ?? 'the club'} or spend on a membership earns 1 point. Trade points
            for club swag in the Swag bag. Giving without an account still works.
          </Text>
        </div>
        {error && (
          <Alert color="red" variant="light">
            {error}
          </Alert>
        )}
        {returningWithLink ? (
          <>
            <TextInput
              label="Confirm your email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.currentTarget.value)}
            />
            <Button
              size="md"
              loading={busy}
              disabled={!EMAIL_RE.test(email.trim())}
              onClick={() => run(() => finishLink())}
            >
              Finish signing in
            </Button>
          </>
        ) : sentTo ? (
          <Alert color="forest" variant="light" icon={<IconMail />}>
            Check {sentTo} for a sign-in link. Gifts you made earlier with this email count toward your points.
            {demoLink && (
              <Button mt="sm" size="xs" variant="white" onClick={() => run(() => finishLink(demoLink))}>
                Open the link (demo)
              </Button>
            )}
          </Alert>
        ) : (
          <>
            <Button
              size="md"
              leftSection={<IconBrandGoogle size={18} />}
              onClick={() => run(() => signInWithPopup(auth, googleProvider))}
            >
              Continue with Google
            </Button>
            <Divider label="or" labelPosition="center" />
            <TextInput
              label="Email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.currentTarget.value)}
            />
            <Button
              size="md"
              variant="default"
              leftSection={<IconMail size={18} />}
              loading={busy}
              disabled={!EMAIL_RE.test(email.trim())}
              onClick={() => run(sendLink)}
            >
              Email me a sign-in link
            </Button>
            {useEmulators && (
              <Button
                variant="subtle"
                onClick={() => run(() => signInWithEmailAndPassword(auth, 'rider@potomba.test', 'trailosaurus'))}
              >
                Demo trail user (emulator)
              </Button>
            )}
          </>
        )}
      </Stack>
    </Paper>
  )
}

/** The Auth emulator doesn't send email; it lists the codes it would have sent. */
async function emulatorSignInLink(email: string): Promise<string | null> {
  const res = await fetch('/emulator/v1/projects/demo-trailosaurus/oobCodes')
  const { oobCodes = [] } = (await res.json()) as {
    oobCodes?: { email: string; oobCode: string; requestType: string }[]
  }
  const code = oobCodes.findLast((c) => c.email === email && c.requestType === 'EMAIL_SIGNIN')
  return code ? `${window.location.origin}/account?mode=signIn&oobCode=${code.oobCode}&apiKey=demo-key` : null
}

function Profile() {
  const { user, supporter, signOut } = useAuth()
  const { club, clubId, swag } = useClubData()
  const [activity, setActivity] = useState<MyActivity | null>(null)
  const uid = user?.emailVerified ? user.uid : null
  useEffect(() => (uid ? subscribeMyActivity(clubId, uid, setActivity, () => undefined) : undefined), [clubId, uid])

  if (!uid) {
    return (
      <Alert color="yellow" variant="light">
        Points need a verified email. Sign in with Google or an email link.
        <Button variant="subtle" size="compact-sm" onClick={signOut} mt={6}>
          Sign out
        </Button>
      </Alert>
    )
  }

  const balance = pointsBalance(supporter)
  // The cheapest swag still out of reach is the next ring to close.
  const next = swag
    .filter((s) => s.active && s.stock > 0 && s.pointsPrice !== null && s.pointsPrice > balance)
    .toSorted((a, b) => (a.pointsPrice ?? 0) - (b.pointsPrice ?? 0))[0]
  const affordable = affordableSwag(swag, balance).length

  const rows = [
    ...(activity?.donations ?? []).map((d) => ({
      id: d.id,
      at: d.createdAt,
      label: 'Gift',
      detail: formatCents(d.amountCents, { exact: true }),
      points: pointsFor(d.amountCents),
    })),
    ...(activity?.members ?? []).map((m) => ({
      id: m.id,
      at: m.createdAt,
      label: `${m.tierName} membership`,
      detail: formatCents(m.amountCents),
      points: pointsFor(m.amountCents),
    })),
    ...(activity?.orders ?? []).map((o) => ({
      id: o.id,
      at: o.createdAt,
      label: o.size ? `${o.itemName} (${o.size})` : o.itemName,
      detail: o.status === 'picked_up' ? 'Picked up' : `Pick up: ${o.pickupSpot || 'ask the club'}`,
      points: -o.pointsSpent,
    })),
  ].toSorted((a, b) => b.at - a.at)

  return (
    <Stack gap="lg">
      <div>
        <Title order={2}>{supporter?.name || user?.displayName || 'Trail friend'}</Title>
        <Text size="sm" c="dimmed">
          {user?.email} · {club?.shortName} points
        </Text>
      </div>
      <Paper withBorder radius="lg" p="md">
        <Group wrap="nowrap" gap="md">
          <Rings
            size={104}
            thickness={14}
            rings={[
              {
                progress: next?.pointsPrice ? balance / next.pointsPrice : 1,
                color: RING_COLORS.project,
              },
            ]}
          >
            <Text fw={800} size="lg" className="num">
              {balance.toLocaleString()}
            </Text>
          </Rings>
          <div>
            <Text size="xs" c="dimmed" tt="uppercase" fw={600}>
              Points to spend
            </Text>
            <Text size="sm">
              {next?.pointsPrice
                ? `${formatPoints(next.pointsPrice - balance)} to go for ${next.name}.`
                : 'Keep giving to earn more.'}
            </Text>
            {affordable > 0 && (
              <Badge color="#FB7423" variant="filled" autoContrast mt={6}>
                {affordable} {affordable === 1 ? 'item' : 'items'} you can get now
              </Badge>
            )}
          </div>
        </Group>
      </Paper>
      <Tabs defaultValue="swag">
        <Tabs.List mb="sm">
          <Tabs.Tab value="swag">Swag bag</Tabs.Tab>
          <Tabs.Tab value="activity">Activity</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="swag">{club && <SwagBag club={club} />}</Tabs.Panel>
        <Tabs.Panel value="activity">
          <Stack gap="xs">
            {activity === null ? (
              <Loader size="sm" />
            ) : rows.length === 0 ? (
              <Text size="sm" c="dimmed">
                No gifts yet. Chip in to a project on the map to earn your first points.
              </Text>
            ) : (
              rows.map((r) => (
                <Paper key={r.id} withBorder radius="md" p="sm">
                  <Group justify="space-between" wrap="nowrap">
                    <div style={{ minWidth: 0 }}>
                      <Text size="sm" fw={600} truncate>
                        {r.label}
                      </Text>
                      <Text size="xs" c="dimmed">
                        {new Date(r.at).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}{' '}
                        · {r.detail}
                      </Text>
                    </div>
                    {r.points !== 0 && (
                      <Badge variant="light" color={r.points > 0 ? 'forest' : 'blaze'}>
                        {r.points > 0 ? '+' : '−'}
                        {formatPoints(Math.abs(r.points))}
                      </Badge>
                    )}
                  </Group>
                </Paper>
              ))
            )}
          </Stack>
        </Tabs.Panel>
      </Tabs>
      <Button variant="subtle" color="gray" onClick={signOut} style={{ alignSelf: 'flex-start' }}>
        Sign out
      </Button>
    </Stack>
  )
}

function SectionLabel({ children }: { children: string }) {
  return (
    <Text size="xs" fw={700} tt="uppercase" c="dimmed" style={{ letterSpacing: '0.06em' }}>
      {children}
    </Text>
  )
}
