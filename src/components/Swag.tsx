import { Alert, Badge, Button, Chip, Group, Image, Modal, Paper, SegmentedControl, Select, SimpleGrid, Stack, Text, TextInput, Title, UnstyledButton } from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'
import { IconInfoCircle, IconShoppingBag } from '@tabler/icons-react'
import { useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { useClubData } from '../lib/ClubDataContext'
import { orderSwag } from '../lib/data'
import { useEmulators } from '../lib/firebase'
import { formatCents } from '../lib/money'
import { formatPoints, pointsBalance } from '../lib/points'
import type { Club, SwagItem } from '../lib/types'

const LOW_STOCK = 5

export function priceLabel(item: SwagItem): string {
  return [item.priceCents !== null && formatCents(item.priceCents, { exact: true }), item.pointsPrice !== null && formatPoints(item.pointsPrice)]
    .filter(Boolean)
    .join(' or ')
}

/** "Swag bag": club gear people can get with points or buy outright, picked up in person. */
export function SwagBag({ club }: { club: Club }) {
  const { swag } = useClubData()
  const { user, supporter } = useAuth()
  const [open, setOpen] = useState<SwagItem | null>(null)
  const sellsForMoney = club.stripeChargesEnabled || useEmulators
  const balance = pointsBalance(supporter)
  const signedIn = Boolean(user?.emailVerified)
  // Items you can get with points now first, then the closest to reach, then cash only, then sold out.
  const rank = (s: SwagItem) =>
    s.stock < 1 ? 3 : s.pointsPrice === null ? 2 : signedIn && s.pointsPrice <= balance ? 0 : 1
  const items = swag
    .filter((s) => s.active && (s.pointsPrice !== null || (s.priceCents !== null && sellsForMoney)))
    .toSorted((a, b) => rank(a) - rank(b) || (a.pointsPrice ?? 0) - (b.pointsPrice ?? 0))
  if (items.length === 0) return null

  return (
    <Stack gap="xs">
      <SimpleGrid cols={2} spacing="xs">
        {items.map((item) => (
          <UnstyledButton key={item.id} onClick={() => setOpen(item)}>
            <Paper withBorder radius="md" p="xs" className="tap-card" h="100%">
              <SwagPhoto item={item} h={96} />
              <Text fw={700} size="sm" mt={6} lineClamp={1}>
                {item.name}
              </Text>
              <Text size="xs" c="dimmed">
                {item.stock < 1 ? 'Sold out' : priceLabel(item)}
              </Text>
              {item.stock > 0 && <PointsTag item={item} balance={balance} signedIn={signedIn} />}
            </Paper>
          </UnstyledButton>
        ))}
      </SimpleGrid>
      <Text size="xs" c="dimmed">
        Every $1 you give or spend on a membership earns 1 point. Pick up at {club.shortName} events.
      </Text>
      {open && <SwagModal club={club} item={open} sellsForMoney={sellsForMoney} onClose={() => setOpen(null)} />}
    </Stack>
  )
}

function PointsTag({ item, balance, signedIn }: { item: SwagItem; balance: number; signedIn: boolean }) {
  const props = { size: 'sm', mt: 6, radius: 'sm' } as const
  if (item.pointsPrice === null) {
    return (
      <Badge {...props} color="gray" variant="outline">
        Cash only
      </Badge>
    )
  }
  if (!signedIn) {
    return (
      <Badge {...props} color="forest" variant="outline">
        Points eligible
      </Badge>
    )
  }
  return item.pointsPrice <= balance ? (
    <Badge {...props} color="forest" variant="filled">
      Get with points
    </Badge>
  ) : (
    <Badge {...props} color="forest" variant="outline">
      {formatPoints(item.pointsPrice - balance)} to go
    </Badge>
  )
}

function SwagPhoto({ item, h }: { item: SwagItem; h: number }) {
  return item.photoUrl ? (
    <Image src={item.photoUrl} h={h} radius="sm" alt="" loading="lazy" />
  ) : (
    <div className="swag-placeholder" style={{ height: h }}>
      <IconShoppingBag size={h / 2.4} stroke={1.4} />
    </div>
  )
}

function SwagModal({ club, item, sellsForMoney, onClose }: { club: Club; item: SwagItem; sellsForMoney: boolean; onClose: () => void }) {
  const isMobile = useMediaQuery('(max-width: 48em)')
  const { user, supporter } = useAuth()
  const canPoints = item.pointsPrice !== null
  const canMoney = item.priceCents !== null && sellsForMoney
  const [payWith, setPayWith] = useState<'points' | 'money'>(canPoints ? 'points' : 'money')
  const [size, setSize] = useState(item.sizes[0] ?? '')
  const [pickupSpot, setPickupSpot] = useState<string | null>(club.swagPickupSpots[0] ?? null)
  const [name, setName] = useState(supporter?.name || user?.displayName || '')
  const [email, setEmail] = useState(user?.email ?? '')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  const balance = pointsBalance(supporter)
  const short = payWith === 'points' && item.pointsPrice !== null ? item.pointsPrice - balance : 0
  const needsSpot = club.swagPickupSpots.length > 0 && !pickupSpot
  const moneyReady = name.trim() !== '' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  const ready = item.stock > 0 && !needsSpot && (payWith === 'points' ? !!user && short <= 0 : moneyReady)

  async function submit() {
    setSubmitting(true)
    setError(null)
    try {
      const expectedPrice = (payWith === 'points' ? item.pointsPrice : item.priceCents) ?? 0
      const result = await orderSwag({ clubId: club.id, itemId: item.id, size, payWith, pickupSpot: pickupSpot ?? '', name, email, expectedPrice })
      if (result.mode === 'stripe') {
        window.location.assign(result.url)
        return
      }
      setDone(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal opened onClose={onClose} fullScreen={isMobile} size="md" radius="lg" title={<Text fw={700}>Swag bag</Text>}>
      {done ? (
        <Stack align="center" py="md" gap="sm">
          <Title order={2}>It&apos;s yours!</Title>
          <Text ta="center">
            {item.name}
            {size && ` (${size})`} is waiting for you{pickupSpot ? ` at ${pickupSpot}` : ''}. Show your name at pickup.
          </Text>
          <Button onClick={onClose}>Done</Button>
        </Stack>
      ) : (
        <Stack gap="md">
          <SwagPhoto item={item} h={200} />
          <div>
            <Group justify="space-between" wrap="nowrap">
              <Title order={3}>{item.name}</Title>
              {item.stock > 0 && item.stock <= LOW_STOCK && <Badge color="blaze" variant="light">Only {item.stock} left</Badge>}
            </Group>
            <Text size="sm" fw={700} className="num">
              {priceLabel(item)}
            </Text>
            {item.description && <Text size="sm" mt={4}>{item.description}</Text>}
          </div>
          {canPoints && canMoney && (
            <SegmentedControl
              value={payWith}
              onChange={(v) => setPayWith(v as 'points' | 'money')}
              data={[
                { value: 'points', label: `Use ${formatPoints(item.pointsPrice ?? 0)}` },
                { value: 'money', label: `Pay ${formatCents(item.priceCents ?? 0, { exact: true })}` },
              ]}
            />
          )}
          {item.sizes.length > 0 && (
            <Chip.Group multiple={false} value={size} onChange={setSize}>
              <Group gap="xs">
                {item.sizes.map((s) => (
                  <Chip key={s} value={s} color="forest">
                    {s}
                  </Chip>
                ))}
              </Group>
            </Chip.Group>
          )}
          {club.swagPickupSpots.length > 0 && (
            <Select label="Pick up at" data={club.swagPickupSpots} value={pickupSpot} onChange={setPickupSpot} allowDeselect={false} />
          )}
          {payWith === 'money' && (
            <>
              <TextInput label="Name for pickup" value={name} onChange={(e) => setName(e.currentTarget.value)} />
              <TextInput label="Email" description="For your receipt" type="email" value={email} onChange={(e) => setEmail(e.currentTarget.value)} />
            </>
          )}
          {payWith === 'money' && useEmulators && (
            <Alert icon={<IconInfoCircle />} color="yellow" variant="light" p="xs">
              Demo mode: no card is charged.
            </Alert>
          )}
          {error && (
            <Alert color="red" variant="light" p="xs">
              {error}
            </Alert>
          )}
          {payWith === 'points' && !user ? (
            <Button
              size="lg"
              onClick={() => {
                onClose()
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
            >
              Sign in above to use points
            </Button>
          ) : (
            <Button size="lg" className="cta-donate" disabled={!ready} loading={submitting} onClick={submit}>
              {item.stock < 1
                ? 'Sold out'
                : payWith === 'points'
                  ? short > 0
                    ? `${formatPoints(short)} to go`
                    : `Get it for ${formatPoints(item.pointsPrice ?? 0)}`
                  : `Buy for ${formatCents(item.priceCents ?? 0, { exact: true })}`}
            </Button>
          )}
          {payWith === 'points' && user && (
            <Text size="xs" c="dimmed" ta="center">
              You have {formatPoints(balance)}.
            </Text>
          )}
        </Stack>
      )}
    </Modal>
  )
}
