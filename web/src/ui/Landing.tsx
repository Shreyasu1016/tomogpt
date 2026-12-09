import { useId, useState, type FormEvent } from 'react'
import { api, ApiError, passwordError, usernameError, type User } from '../api'
import { Logo } from './common'

const STEPS = [
  { n: '01', title: 'Hatch', body: 'Crack open a scrap egg and name your bot.' },
  { n: '02', title: 'Feed it real junk on camera', body: 'Go live, hold up a biscuit or a spoon, ask if it wants to eat.' },
  { n: '03', title: 'It becomes what it eats', body: 'Every meal grows a part in that thing’s color and shapes its personality.' },
]

export default function Landing({ onAuthed }: { onAuthed: (u: User) => void }) {
  return (
    <div className="min-h-dvh">
      <header className="safe-x mx-auto flex max-w-[1120px] items-center justify-between py-4">
        <Logo />
        <a href="#/leaderboard" className="link btn btn-quiet -mr-3 text-[14px]">
          Leaderboard
        </a>
      </header>

      <main className="safe-x safe-bottom mx-auto grid max-w-[1120px] gap-8 pt-4 lg:grid-cols-[1fr_400px] lg:gap-16 lg:pt-16">
        <section className="min-w-0">
          <div className="flex items-center gap-3">
            <span className="hazard h-2.5 w-10 rounded-[3px]" aria-hidden="true" />
            <p className="eyebrow">RoboFiesta · TomoGPTchi</p>
          </div>
          <h1 className="font-display text-balance mt-4 text-[40px] leading-[1.02] font-extrabold sm:text-[56px] lg:text-[64px]">
            Feed it junk.
            <br />
            <span className="text-orange">It becomes</span>
            <br />
            what it eats.
          </h1>
          <p className="mt-5 max-w-[34ch] text-[17px] text-muted">
            A robot pet you feed with real junk you show it on camera, and what you feed it becomes who it is.
          </p>

          <ol className="mt-10 hidden gap-px overflow-hidden rounded-2xl border border-line bg-line lg:grid lg:grid-cols-3">
            {STEPS.map((s) => (
              <Step key={s.n} {...s} />
            ))}
          </ol>
        </section>

        <AuthCard onAuthed={onAuthed} />

        <ol className="grid gap-px overflow-hidden rounded-2xl border border-line bg-line lg:hidden">
          {STEPS.map((s) => (
            <Step key={s.n} {...s} />
          ))}
        </ol>
      </main>
    </div>
  )
}

function Step({ n, title, body }: { n: string; title: string; body: string }) {
  return (
    <li className="bg-panel p-5">
      <p className="font-mono text-[11px] tracking-[0.08em] text-orange tnum">STEP {n}</p>
      <p className="mt-2 font-semibold">{title}</p>
      <p className="mt-1 text-[14px] text-muted">{body}</p>
    </li>
  )
}

type Mode = 'login' | 'signup'

function AuthCard({ onAuthed }: { onAuthed: (u: User) => void }) {
  const [mode, setMode] = useState<Mode>('signup')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [touched, setTouched] = useState({ u: false, p: false })
  const [pending, setPending] = useState<'form' | 'demo' | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)
  const id = useId()

  const uErr = usernameError(username)
  const pErr = passwordError(password)
  // Login only needs non-empty fields; signup checks the full rules.
  const showU = touched.u && (mode === 'signup' ? uErr : username ? null : uErr)
  const showP = touched.p && (mode === 'signup' ? pErr : password ? null : pErr)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setTouched({ u: true, p: true })
    setServerError(null)
    if (mode === 'signup' ? uErr || pErr : !username || !password) return
    setPending('form')
    try {
      const res = mode === 'signup' ? await api.signup(username, password) : await api.login(username, password)
      onAuthed(res.user)
    } catch (err) {
      const e = err as ApiError
      if (mode === 'login' && e.status === 401) setServerError('Wrong username or password.')
      else if (mode === 'signup' && e.status === 409) setServerError('That username is taken. Try another.')
      else setServerError(e.message)
      setPending(null)
    }
  }

  async function demo() {
    setServerError(null)
    setPending('demo')
    try {
      const res = await api.login('demo', 'kabaadi123')
      onAuthed(res.user)
    } catch (err) {
      setServerError((err as ApiError).message)
      setPending(null)
    }
  }

  function switchMode(m: Mode) {
    setMode(m)
    setServerError(null)
    setTouched({ u: false, p: false })
  }

  return (
    <section aria-label="Sign in" className="panel rivets self-start p-5 sm:p-6">
      <div role="tablist" aria-label="Account" className="grid grid-cols-2 gap-1 rounded-xl bg-[#12100d] p-1">
        {(['signup', 'login'] as const).map((m) => (
          <button
            key={m}
            role="tab"
            type="button"
            id={`${id}-tab-${m}`}
            aria-selected={mode === m}
            aria-controls={`${id}-panel`}
            tabIndex={mode === m ? 0 : -1}
            onClick={() => switchMode(m)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                const next = m === 'signup' ? 'login' : 'signup'
                switchMode(next)
                document.getElementById(`${id}-tab-${next}`)?.focus()
              }
            }}
            className={`min-h-10 rounded-[9px] text-[14px] font-semibold transition-colors duration-150 ${
              mode === m ? 'bg-panel-3 text-ink' : 'text-muted'
            }`}
          >
            {m === 'signup' ? 'New bot' : 'Log in'}
          </button>
        ))}
      </div>

      <form
        id={`${id}-panel`}
        role="tabpanel"
        aria-labelledby={`${id}-tab-${mode}`}
        onSubmit={submit}
        noValidate
        className="mt-5 flex flex-col gap-4"
      >
        <div>
          <label htmlFor={`${id}-u`} className="eyebrow mb-1.5 block">
            Username
          </label>
          <input
            id={`${id}-u`}
            className="field font-mono"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={20}
            value={username}
            onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s/g, ''))}
            onBlur={() => setTouched((t) => ({ ...t, u: true }))}
            aria-invalid={!!showU}
            aria-describedby={`${id}-u-msg`}
            placeholder="scrap_master"
          />
          <p id={`${id}-u-msg`} className={`mt-1.5 text-[13px] ${showU ? 'text-danger' : 'text-dim'}`}>
            {showU || (mode === 'signup' ? '3 to 20 characters: a-z, 0-9, _' : ' ')}
          </p>
        </div>
        <div>
          <label htmlFor={`${id}-p`} className="eyebrow mb-1.5 block">
            Password
          </label>
          <input
            id={`${id}-p`}
            type="password"
            className="field"
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            maxLength={72}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onBlur={() => setTouched((t) => ({ ...t, p: true }))}
            aria-invalid={!!showP}
            aria-describedby={`${id}-p-msg`}
          />
          <p id={`${id}-p-msg`} className={`mt-1.5 text-[13px] ${showP ? 'text-danger' : 'text-dim'}`}>
            {showP || (mode === 'signup' ? 'At least 6 characters' : ' ')}
          </p>
        </div>

        {serverError && (
          <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-[14px]">
            {serverError}
          </p>
        )}

        <button type="submit" className="btn btn-primary w-full" disabled={pending !== null} aria-busy={pending === 'form'}>
          {pending === 'form' ? (
            <span className="spinner !border-black/20 !border-t-black/70" aria-hidden="true" />
          ) : null}
          {mode === 'signup' ? 'Create account & get egg' : 'Log in'}
        </button>
      </form>

      <div className="my-5 flex items-center gap-3" aria-hidden="true">
        <span className="h-px flex-1 bg-line" />
        <span className="eyebrow">or</span>
        <span className="h-px flex-1 bg-line" />
      </div>

      <button type="button" className="btn btn-ghost w-full" onClick={demo} disabled={pending !== null} aria-busy={pending === 'demo'}>
        {pending === 'demo' && <span className="spinner" aria-hidden="true" />}
        Try the demo bot
      </button>
      <p className="mt-2 text-center text-[13px] text-dim">No sign-up. Logs in as the shared demo account.</p>
    </section>
  )
}
