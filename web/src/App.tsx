import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { PetView } from '@shared/types'
import { api, ApiError, setUnauthorizedHandler, type User } from './api'
import Landing from './ui/Landing'
import Hatch from './ui/Hatch'
import Home from './ui/Home'
import Leaderboard from './ui/Leaderboard'
import { ErrorBox, Logo, Spinner } from './ui/common'
import { ToastProvider, useToast } from './ui/Toasts'
import type { EmoteState } from './ui/types'

type Route = 'home' | 'leaderboard'
const readRoute = (): Route => (window.location.hash.startsWith('#/leaderboard') ? 'leaderboard' : 'home')

type Auth = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'out' } | { kind: 'in'; user: User }
type PetState = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ok'; pet: PetView }

export default function App() {
  return (
    <ToastProvider>
      <Shell />
    </ToastProvider>
  )
}

function Shell() {
  const toast = useToast()
  const [route, setRoute] = useState<Route>(readRoute)
  const [auth, setAuth] = useState<Auth>({ kind: 'loading' })
  const [petState, setPetState] = useState<PetState>({ kind: 'loading' })
  const [emote, setEmote] = useState<EmoteState>(null)
  // Bumped on every pet write so a slow background refresh can't overwrite a newer result.
  const petVersion = useRef(0)

  useEffect(() => {
    const onHash = () => {
      setRoute(readRoute())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const checkSession = useCallback(async () => {
    setAuth({ kind: 'loading' })
    try {
      const res = await api.me()
      setAuth({ kind: 'in', user: res.user })
    } catch (err) {
      const e = err as ApiError
      setAuth(e.status === 401 ? { kind: 'out' } : { kind: 'error', message: e.message })
    }
  }, [])

  useEffect(() => {
    void checkSession()
  }, [checkSession])

  const authRef = useRef(auth)
  authRef.current = auth
  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (authRef.current.kind !== 'in') return
      authRef.current = { kind: 'out' }
      toast({ tone: 'info', title: 'Session expired', detail: 'Log in again to see your bot.' })
      setAuth({ kind: 'out' })
      setPetState({ kind: 'loading' })
      setEmote(null)
    })
    return () => setUnauthorizedHandler(null)
  }, [toast])

  const setPet = useCallback((pet: PetView) => {
    petVersion.current++
    setPetState({ kind: 'ok', pet })
  }, [])

  const loadPet = useCallback(async (background: boolean) => {
    const v = petVersion.current
    if (!background) setPetState({ kind: 'loading' })
    try {
      const res = await api.pet()
      if (petVersion.current !== v) return
      petVersion.current++
      setPetState({ kind: 'ok', pet: res.pet })
    } catch (err) {
      const e = err as ApiError
      // A failed background refresh keeps the pet on screen.
      if (!background && e.status !== 401) setPetState({ kind: 'error', message: e.message })
    }
  }, [])

  const loggedIn = auth.kind === 'in'
  useEffect(() => {
    if (!loggedIn) return
    void loadPet(false)
    const tick = () => {
      if (document.visibilityState === 'visible') void loadPet(true)
    }
    const id = window.setInterval(tick, 60_000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [loggedIn, loadPet])

  const logout = useCallback(async () => {
    try {
      await api.logout()
    } catch {
      // Cookie may already be gone; log out locally either way.
    }
    setAuth({ kind: 'out' })
    setPetState({ kind: 'loading' })
    setEmote(null)
    window.location.hash = '#/'
  }, [])

  const user = auth.kind === 'in' ? auth.user : null

  if (route === 'leaderboard') {
    return (
      <div className="min-h-dvh">
        <TopBar user={user} route={route} onLogout={logout} />
        <Leaderboard me={user?.username ?? null} />
      </div>
    )
  }

  if (auth.kind === 'loading') return <FullScreen><Spinner label="Opening the workshop" /></FullScreen>
  if (auth.kind === 'error')
    return (
      <FullScreen>
        <div className="w-full max-w-[400px]">
          <ErrorBox title="Can't reach the workshop" message={auth.message} onRetry={() => void checkSession()} />
        </div>
      </FullScreen>
    )
  if (auth.kind === 'out') return <Landing onAuthed={(u) => setAuth({ kind: 'in', user: u })} />

  return (
    <div className="min-h-dvh">
      <TopBar user={auth.user} route={route} onLogout={logout} />
      {petState.kind === 'loading' && (
        <div className="grid h-[60dvh] place-items-center">
          <Spinner label="Finding your bot" />
        </div>
      )}
      {petState.kind === 'error' && (
        <div className="safe-x mx-auto max-w-[480px] pt-10">
          <ErrorBox title="Couldn't load your bot" message={petState.message} onRetry={() => void loadPet(false)} />
        </div>
      )}
      {petState.kind === 'ok' &&
        (petState.pet.stage === 'egg' ? (
          <Hatch
            pet={petState.pet}
            emote={emote}
            onHatched={(p) => {
              setPet(p)
              setEmote({ kind: 'hatch', at: Date.now() })
            }}
          />
        ) : (
          <Home pet={petState.pet} setPet={setPet} emote={emote} setEmote={setEmote} />
        ))}
    </div>
  )
}

function FullScreen({ children }: { children: ReactNode }) {
  return <div className="safe-x grid min-h-dvh place-items-center">{children}</div>
}

function TopBar({ user, route, onLogout }: { user: User | null; route: Route; onLogout: () => void }) {
  return (
    <header className="safe-x mx-auto flex max-w-[1180px] items-center justify-between gap-3 py-3 sm:py-4" style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}>
      <a href="#/" className="-ml-1 rounded-lg px-1 py-1.5" aria-label="Kabaadi Bot home">
        <Logo />
      </a>
      <nav className="flex items-center gap-1" aria-label="Main">
        {route === 'leaderboard' ? (
          <a href="#/" className="link btn btn-quiet !px-3 text-[14px]">
            {user ? 'My bot' : 'Log in'}
          </a>
        ) : (
          <a href="#/leaderboard" className="link btn btn-quiet !px-3 text-[14px]">
            Leaderboard
          </a>
        )}
        {user && (
          <button type="button" className="btn btn-ghost !min-h-10 !px-3 text-[14px]" onClick={onLogout} title={`Logged in as ${user.username}`}>
            Log out
          </button>
        )}
      </nav>
    </header>
  )
}
