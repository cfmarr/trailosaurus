import { onAuthStateChanged, signOut as fbSignOut, type User } from 'firebase/auth'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { doc, getDoc } from 'firebase/firestore'
import { auth, db } from '../lib/firebase'
import { useClubData } from '../lib/ClubDataContext'

interface AuthState {
  user: User | null
  loading: boolean
  isManager: boolean
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const { clubId } = useClubData()
  const [user, setUser] = useState<User | null | undefined>(undefined)
  const [managerOf, setManagerOf] = useState<{ key: string; isManager: boolean } | null>(null)

  useEffect(() => onAuthStateChanged(auth, setUser), [])

  const email = user?.emailVerified ? user.email : null
  const key = `${clubId}/${email}`
  useEffect(() => {
    if (!email) return
    let cancelled = false
    getDoc(doc(db, 'clubs', clubId, 'managers', email))
      .then((snap) => !cancelled && setManagerOf({ key, isManager: snap.exists() }))
      .catch(() => !cancelled && setManagerOf({ key, isManager: false }))
    return () => {
      cancelled = true
    }
  }, [clubId, email, key])

  const isManager = Boolean(email && managerOf?.key === key && managerOf.isManager)
  const value: AuthState = {
    user: user ?? null,
    loading: user === undefined || Boolean(email && managerOf?.key !== key),
    isManager,
    signOut: () => fbSignOut(auth),
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
