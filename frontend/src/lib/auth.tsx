import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { api, tokens } from './api'
import type { User } from './types'

type LoginResult = { access: string; refresh: string; user: User; is_new?: boolean; organizer_new?: boolean }

type AuthCtx = {
  user: User | null
  loading: boolean
  signIn: (r: LoginResult) => void
  signOut: () => void
  reload: () => Promise<User | null>
  setUser: (u: User) => void
  /** Open the guest "Get In" popup; resolves the callback after sign-in. */
  requireLogin: (onDone?: (u: User) => void) => void
  loginOpen: boolean
  closeLogin: () => void
  completeLogin: (u: User) => void
}

const Ctx = createContext<AuthCtx>(null as unknown as AuthCtx)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User | null>(null)
  const [loading, setLoading] = useState(!!tokens.access)
  const [loginOpen, setLoginOpen] = useState(false)
  const pending = useRef<((u: User) => void) | undefined>(undefined)
  const qc = useQueryClient()

  const reload = useCallback(async () => {
    if (!tokens.access) {
      setUserState(null)
      setLoading(false)
      return null
    }
    try {
      const u = await api<User>('/auth/me')
      setUserState(u)
      return u
    } catch {
      tokens.clear()
      setUserState(null)
      return null
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    reload()
    const onLogout = () => setUserState(null)
    window.addEventListener('sih:logout', onLogout)
    return () => window.removeEventListener('sih:logout', onLogout)
  }, [reload])

  const signIn = useCallback((r: LoginResult) => {
    tokens.set(r.access, r.refresh)
    setUserState(r.user)
    qc.invalidateQueries()
  }, [qc])

  const signOut = useCallback(() => {
    tokens.clear()
    setUserState(null)
    qc.clear()
  }, [qc])

  const requireLogin = useCallback((onDone?: (u: User) => void) => {
    if (user) { onDone?.(user); return }
    pending.current = onDone
    setLoginOpen(true)
  }, [user])

  const completeLogin = useCallback((u: User) => {
    setLoginOpen(false)
    const cb = pending.current
    pending.current = undefined
    cb?.(u)
  }, [])

  return (
    <Ctx.Provider value={{
      user, loading, signIn, signOut, reload, setUser: setUserState, requireLogin, loginOpen,
      closeLogin: () => { pending.current = undefined; setLoginOpen(false) }, completeLogin,
    }}>
      {children}
    </Ctx.Provider>
  )
}

export const useAuth = () => useContext(Ctx)
