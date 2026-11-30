import { Badge, Button, Group, Modal, NumberInput, Paper, SegmentedControl, Stack, Switch, Table, Text, Textarea, TextInput, Title, UnstyledButton } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconPlus } from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import { priceLabel } from '../../components/Swag'
import { useClubData } from '../../lib/ClubDataContext'
import { deleteSwagItem, saveSwagItem, saveSwagPickupSpots, setOrderStatus, subscribeOrders } from '../../lib/data'
import { formatCents, MAX_DONATION_CENTS, MIN_DONATION_CENTS } from '../../lib/money'
import { formatPoints } from '../../lib/points'
import type { Club, SwagItem, SwagOrder } from '../../lib/types'
import { PhotoField } from './PhotoField'

// Match the lengths orderSwag accepts, so saved options always validate at checkout.
const MAX_SIZE = 40
const MAX_SPOT = 120

const notifyError = (err: unknown) =>
  notifications.show({ message: err instanceof Error ? err.message : 'Save failed', color: 'red' })

export function SwagTab({ club }: { club: Club }) {
  const { swag } = useClubData()
  const [editing, setEditing] = useState<SwagItem | 'new' | null>(null)
  return (
    <Stack gap="xl">
      <Stack gap="xs">
        <Group justify="space-between">
          <div>
            <Title order={4}>Swag bag</Title>
            <Text size="sm" c="dimmed">
              Trail users get swag with points (1 point per $1 given or spent on memberships) or buy it outright.
            </Text>
          </div>
          <Button leftSection={<IconPlus size={16} />} onClick={() => setEditing('new')}>
            New item
          </Button>
        </Group>
        {swag.map((item) => (
          <UnstyledButton key={item.id} onClick={() => setEditing(item)}>
            <Paper withBorder p="sm" radius="md" className="tap-card">
              <Group justify="space-between" wrap="nowrap">
                <div style={{ minWidth: 0 }}>
                  <Text fw={700} size="sm" truncate>
                    {item.name}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {priceLabel(item)} · {item.stock} in stock
                  </Text>
                </div>
                {!item.active && <Badge color="gray" variant="light">Hidden</Badge>}
                {item.active && item.stock < 1 && <Badge color="blaze" variant="light">Sold out</Badge>}
              </Group>
            </Paper>
          </UnstyledButton>
        ))}
      </Stack>
      <PickupSpots club={club} />
      <Orders />
      {editing && <SwagItemModal item={editing === 'new' ? null : editing} nextOrder={swag.length} onClose={() => setEditing(null)} />}
    </Stack>
  )
}

function SwagItemModal({ item, nextOrder, onClose }: { item: SwagItem | null; nextOrder: number; onClose: () => void }) {
  const { clubId } = useClubData()
  const [name, setName] = useState(item?.name ?? '')
  const [description, setDescription] = useState(item?.description ?? '')
  const [photoUrl, setPhotoUrl] = useState(item?.photoUrl ?? null)
  const [price, setPrice] = useState<number | string>(item?.priceCents != null ? item.priceCents / 100 : '')
  const [points, setPoints] = useState<number | string>(item?.pointsPrice ?? '')
  const [sizes, setSizes] = useState(item?.sizes.join(', ') ?? '')
  const [stock, setStock] = useState<number | string>(item?.stock ?? 10)
  const [active, setActive] = useState(item?.active ?? true)
  const [saving, setSaving] = useState(false)

  const priceCents = price === '' ? null : Math.round(Number(price) * 100)
  const pointsPrice = points === '' ? null : Math.trunc(Number(points))
  const error =
    !name.trim()
      ? 'Give it a name.'
      : priceCents === null && pointsPrice === null
        ? 'Set a price, a points price, or both.'
        : priceCents !== null && (priceCents < MIN_DONATION_CENTS || priceCents > MAX_DONATION_CENTS)
          ? 'Prices run from $1 to $10,000.'
          : pointsPrice !== null && pointsPrice < 1
            ? 'Points price must be at least 1.'
            : null

  async function save() {
    setSaving(true)
    const newStock = Math.max(0, Math.trunc(Number(stock) || 0))
    try {
      await saveSwagItem(clubId, item?.id ?? null, {
        name: name.trim(),
        description: description.trim(),
        photoUrl,
        priceCents,
        pointsPrice,
        sizes: [...new Set(sizes.split(',').map((s) => s.trim().slice(0, MAX_SIZE)).filter(Boolean))].slice(0, 12),
        stock: newStock,
        active,
        sortOrder: item?.sortOrder ?? nextOrder,
      }, newStock !== item?.stock)
      onClose()
    } catch (err) {
      notifyError(err)
      setSaving(false)
    }
  }

  async function remove() {
    if (!item || !window.confirm(`Delete ${item.name}? Past orders stay in the list.`)) return
    await deleteSwagItem(clubId, item.id).then(onClose, notifyError)
  }

  return (
    <Modal opened onClose={onClose} title={<Text fw={700}>{item ? 'Edit item' : 'New item'}</Text>} radius="lg">
      <Stack>
        <TextInput label="Name" placeholder="POTOMBA trail crew tee" value={name} onChange={(e) => setName(e.currentTarget.value)} />
        <Textarea label="Description" autosize minRows={2} value={description} onChange={(e) => setDescription(e.currentTarget.value)} />
        <PhotoField clubId={clubId} value={photoUrl} onChange={setPhotoUrl} />
        <Group grow>
          <NumberInput label="Price" description="Blank: points only" prefix="$" min={0} decimalScale={2} value={price} onChange={setPrice} />
          <NumberInput label="Points price" description="Blank: money only" min={0} decimalScale={0} value={points} onChange={setPoints} />
        </Group>
        <Group grow>
          <TextInput label="Sizes" description="Comma separated, or blank" placeholder="S, M, L, XL" value={sizes} onChange={(e) => setSizes(e.currentTarget.value)} />
          <NumberInput label="In stock" min={0} decimalScale={0} value={stock} onChange={setStock} />
        </Group>
        <Switch label="Show in the Swag bag" checked={active} onChange={(e) => setActive(e.currentTarget.checked)} />
        {error && (
          <Text size="sm" c="red.4">
            {error}
          </Text>
        )}
        <Group justify="space-between">
          {item ? (
            <Button variant="subtle" color="red" onClick={remove}>
              Delete
            </Button>
          ) : (
            <span />
          )}
          <Button onClick={save} loading={saving} disabled={!!error}>
            Save item
          </Button>
        </Group>
      </Stack>
    </Modal>
  )
}

function PickupSpots({ club }: { club: Club }) {
  const [text, setText] = useState(club.swagPickupSpots.join('\n'))
  const [saving, setSaving] = useState(false)
  async function save() {
    setSaving(true)
    const spots = [...new Set(text.split('\n').map((s) => s.trim().slice(0, MAX_SPOT)).filter(Boolean))].slice(0, 20)
    await saveSwagPickupSpots(club.id, spots).then(
      () => notifications.show({ message: 'Pickup spots saved', color: 'forest' }),
      notifyError,
    )
    setSaving(false)
  }
  return (
    <Stack gap="xs" maw={520}>
      <Textarea
        label="Pickup spots"
        description="One per line. Buyers choose one at checkout."
        autosize
        minRows={2}
        value={text}
        onChange={(e) => setText(e.currentTarget.value)}
      />
      <Button variant="default" onClick={save} loading={saving} style={{ alignSelf: 'flex-start' }}>
        Save pickup spots
      </Button>
    </Stack>
  )
}

function Orders() {
  const { clubId } = useClubData()
  const [orders, setOrders] = useState<SwagOrder[] | null>(null)
  const [show, setShow] = useState<'ready' | 'all'>('ready')
  useEffect(() => subscribeOrders(clubId, setOrders, notifyError), [clubId])
  const ready = orders?.filter((o) => o.status === 'ready') ?? []
  const rows = show === 'ready' ? ready : (orders ?? [])
  return (
    <Stack gap="xs">
      <Group justify="space-between">
        <div>
          <Title order={4}>Orders</Title>
          <Text size="sm" c="dimmed">
            {ready.length} waiting for pickup
          </Text>
        </div>
        <SegmentedControl
          size="xs"
          value={show}
          onChange={(v) => setShow(v as 'ready' | 'all')}
          data={[
            { value: 'ready', label: 'Waiting' },
            { value: 'all', label: 'All' },
          ]}
        />
      </Group>
      {rows.length === 0 ? (
        <Text size="sm" c="dimmed">
          No orders here yet.
        </Text>
      ) : (
        <Table.ScrollContainer minWidth={560}>
          <Table verticalSpacing="xs">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Item</Table.Th>
                <Table.Th>For</Table.Th>
                <Table.Th>Paid</Table.Th>
                <Table.Th>Pickup</Table.Th>
                <Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {rows.map((o) => (
                <Table.Tr key={o.id}>
                  <Table.Td>
                    <Text size="sm">{o.size ? `${o.itemName} (${o.size})` : o.itemName}</Text>
                    {o.oversold && (
                      <Badge color="red" variant="light" size="xs">
                        Sold out: restock or refund
                      </Badge>
                    )}
                    <Text size="xs" c="dimmed">
                      {new Date(o.createdAt).toLocaleDateString()}
                    </Text>
                  </Table.Td>
                  <Table.Td>
                    <Text size="sm">{o.name || '—'}</Text>
                    <Text size="xs" c="dimmed">
                      {o.email}
                    </Text>
                  </Table.Td>
                  <Table.Td>{o.payWith === 'points' ? formatPoints(o.pointsSpent) : formatCents(o.amountCents, { exact: true })}</Table.Td>
                  <Table.Td>{o.pickupSpot || '—'}</Table.Td>
                  <Table.Td>
                    {o.status === 'ready' ? (
                      <Button size="compact-xs" onClick={() => setOrderStatus(clubId, o.id, 'picked_up').catch(notifyError)}>
                        Picked up
                      </Button>
                    ) : (
                      <Button size="compact-xs" variant="subtle" color="gray" onClick={() => setOrderStatus(clubId, o.id, 'ready').catch(notifyError)}>
                        Undo
                      </Button>
                    )}
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      )}
    </Stack>
  )
}
