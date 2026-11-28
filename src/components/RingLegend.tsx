import { Group, Stack, Text } from '@mantine/core'
import { formatCents } from '../lib/money'
import type { RingTotals } from '../lib/rings'

export interface LegendItem {
  label: string
  color: string
  totals: RingTotals
}

export function RingLegend({ items }: { items: LegendItem[] }) {
  return (
    <Stack gap={6} style={{ flex: 1, minWidth: 0 }}>
      {items.map((item) => (
        <Group key={item.label} gap={8} wrap="nowrap" align="flex-start">
          <span
            style={{
              width: 10,
              height: 10,
              borderRadius: 5,
              background: item.color,
              marginTop: 5,
              flex: 'none',
            }}
          />
          <div style={{ minWidth: 0 }}>
            <Text size="xs" c="dimmed" lh={1.2} truncate>
              {item.label}
            </Text>
            <Text size="sm" fw={700} lh={1.3}>
              <span className="num">{formatCents(item.totals.raisedCents)}</span>{' '}
              <Text span size="xs" c="dimmed" fw={500}>
                of {formatCents(item.totals.goalCents)}
              </Text>
            </Text>
          </div>
        </Group>
      ))}
    </Stack>
  )
}
