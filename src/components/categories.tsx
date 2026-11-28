import {
  IconBarrierBlock,
  IconBucketDroplet,
  IconBuildingBridge2,
  IconRoute,
  IconShovel,
  IconSignRight,
  type Icon,
} from '@tabler/icons-react'
import type { ProjectCategory } from '../lib/types'

export const CATEGORIES: Record<ProjectCategory, { label: string; icon: Icon }> = {
  bridge: { label: 'Bridge / boardwalk', icon: IconBuildingBridge2 },
  reroute: { label: 'Reroute', icon: IconRoute },
  drainage: { label: 'Drainage', icon: IconBucketDroplet },
  build: { label: 'New trail build', icon: IconShovel },
  signage: { label: 'Signs & kiosks', icon: IconSignRight },
  maintenance: { label: 'Maintenance', icon: IconBarrierBlock },
}

export function categoryIcon(category: ProjectCategory): Icon {
  return (CATEGORIES[category] ?? CATEGORIES.maintenance).icon
}
