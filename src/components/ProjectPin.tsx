import { IconCheck } from '@tabler/icons-react'
import type { CSSProperties } from 'react'
import { projectRing, ringProgress } from '../lib/rings'
import type { Project } from '../lib/types'
import { categoryIcon } from './categories'
import { RING_COLORS } from './Rings'

export function ProjectPin({ project, selected }: { project: Project; selected: boolean }) {
  const Icon = categoryIcon(project.category)
  const done = project.status !== 'funding'
  const style = {
    '--p': ringProgress(projectRing(project)),
    '--pin-color': done ? RING_COLORS.trail : RING_COLORS.project,
  } as CSSProperties
  return (
    <button
      type="button"
      className="pin"
      data-selected={selected}
      data-done={done}
      style={style}
      aria-label={project.title}
      title={project.title}
    >
      <span className="pin-inner">{done ? <IconCheck size={18} stroke={3} /> : <Icon size={18} stroke={2} />}</span>
    </button>
  )
}
