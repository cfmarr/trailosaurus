import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { subscribeClub, subscribeProjects, subscribeSwag, subscribeTrails, subscribeUpdates } from './data'
import type { Club, Project, SwagItem, Trail, TrailUpdate } from './types'

interface ClubData {
  clubId: string
  club: Club | null
  trails: Trail[]
  projects: Project[]
  updates: TrailUpdate[]
  swag: SwagItem[]
  loading: boolean
  error: string | null
}

const ClubDataContext = createContext<ClubData | null>(null)

export function ClubDataProvider({ clubId, children }: { clubId: string; children: ReactNode }) {
  const [club, setClub] = useState<Club | null | undefined>(undefined)
  const [trails, setTrails] = useState<Trail[] | null>(null)
  const [projects, setProjects] = useState<Project[] | null>(null)
  const [updates, setUpdates] = useState<TrailUpdate[]>([])
  const [swag, setSwag] = useState<SwagItem[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const onError = (err: Error) => setError(err.message)
    const unsubs = [
      subscribeClub(clubId, setClub, onError),
      subscribeTrails(clubId, setTrails, onError),
      subscribeProjects(clubId, setProjects, onError),
      subscribeUpdates(clubId, setUpdates, onError),
      subscribeSwag(clubId, setSwag, onError),
    ]
    return () => unsubs.forEach((u) => u())
  }, [clubId])

  const value: ClubData = {
    clubId,
    club: club ?? null,
    trails: trails ?? [],
    projects: projects ?? [],
    updates,
    swag,
    loading: club === undefined || trails === null || projects === null,
    error,
  }
  return <ClubDataContext.Provider value={value}>{children}</ClubDataContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useClubData(): ClubData {
  const ctx = useContext(ClubDataContext)
  if (!ctx) throw new Error('useClubData must be used inside ClubDataProvider')
  return ctx
}
