import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { SLOT_FOR, type CareAction, type Emote, type Expression, type Meal, type PetView } from '@shared/types'
import PetStage from '../pet/PetStage'
import { useLive } from '../live/useLive'
import { useShake } from '../live/useShake'
import { api, ApiError } from '../api'
import StatMeters from './Stats'
import LivePanel from './LivePanel'
import ChatPanel from './ChatPanel'
import { BuiltFrom, MealsLog } from './Diet'
import { SLOT_LABEL, STAGE_LABEL } from './common'
import { useToast } from './Toasts'
import type { EmoteState } from './types'

const EXPRESSION_LABEL: Record<Expression, string> = {
  happy: 'Happy',
  neutral: 'Chilling',
  sad: 'Sad',
  hungry: 'Hungry',
  tired: 'Sleepy',
}

function age(hours: number) {
  if (hours < 1) return '<1h'
  if (hours < 48) return `${Math.floor(hours)}h`
  return `${Math.floor(hours / 24)}d`
}

export default function Home({
  pet,
  setPet,
  emote,
  setEmote,
}: {
  pet: PetView
  setPet: (p: PetView) => void
  emote: EmoteState
  setEmote: (e: EmoteState) => void
}) {
  const toast = useToast()
  const petRef = useRef(pet)
  petRef.current = pet

  const onLivePet = useCallback(
    ({ pet: next, emote: kind, meal }: { pet: PetView; emote?: Emote; meal?: Meal }) => {
      const prev = petRef.current
      setPet(next)
      if (kind) setEmote({ kind, at: Date.now(), color: meal?.color })
      if (meal) {
        const slot = SLOT_FOR[meal.category]
        const before = prev.parts.find((p) => p.slot === slot)?.count ?? 0
        const after = next.parts.find((p) => p.slot === slot)?.count ?? 0
        const grew = after > before
        toast({
          tone: meal.verdict === 'yum' ? 'meal' : 'yuck',
          color: meal.color,
          title: meal.verdict === 'yum' ? `Ate ${meal.item}` : `Yuck! ${meal.item}`,
          detail: grew ? `${SLOT_LABEL[slot]} ${before === 0 ? 'grew' : 'got bigger'}` : undefined,
        })
      }
    },
    [setPet, setEmote, toast],
  )
  const live = useLive({
    onPet: onLivePet,
    onError: (m) => toast({ tone: 'error', title: 'Live session problem', detail: m }),
  })

  return (
    <main className="safe-x safe-bottom mx-auto grid max-w-[1180px] gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:gap-6">
      <div className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-4 lg:self-start">
        <section aria-label={`${pet.name}, your bot`} className="panel overflow-hidden">
          <div className="pegboard relative h-[46dvh] max-h-[480px] min-h-[300px] lg:h-[min(62dvh,560px)] lg:max-h-none">
            <PetStage
              pet={pet}
              emote={emote}
              levelRef={live.petLevelRef}
              listening={live.status === 'live' && live.micOn}
              onPoke={() => setEmote({ kind: 'jump', at: Date.now() })}
              className="absolute inset-0"
            />
            <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="eyebrow">
                  {STAGE_LABEL[pet.stage]} · age <span className="tnum">{age(pet.ageHours)}</span>
                </p>
                <h1 className="font-display truncate text-[28px] leading-tight font-extrabold sm:text-[32px]">{pet.name}</h1>
              </div>
              <span className="shrink-0 rounded-full border border-line-strong bg-bg/70 px-2.5 py-1 font-mono text-[11px] tracking-[0.06em] text-muted uppercase backdrop-blur">
                {EXPRESSION_LABEL[pet.expression] ?? pet.expression}
              </span>
            </div>
            {live.status === 'live' && (live.micOn || live.cameraOn) && (
              <p className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-2 rounded-full border border-danger/40 bg-bg/80 px-3 py-1.5 text-[13px] font-medium backdrop-blur">
                <span className="rec-dot" aria-hidden="true" />
                {[live.micOn && 'Mic on', live.cameraOn && 'Camera on'].filter(Boolean).join(' · ')}
              </p>
            )}
          </div>
          <div className="border-t border-line p-4 sm:p-5">
            <p className="eyebrow">Personality</p>
            <p className="font-display mt-1 text-[20px] leading-tight font-bold text-orange">{pet.personality.archetype}</p>
            <p className="mt-1 text-[14px] text-muted">{pet.personality.line}</p>
            <div className="mt-5">
              <StatMeters stats={pet.stats} />
            </div>
            <CareActions setPet={setPet} setEmote={setEmote} />
          </div>
        </section>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <LivePanel live={live} petName={pet.name} />
        <ChatPanel petName={pet.name} onPet={setPet} />
        <BuiltFrom parts={pet.parts} />
        <MealsLog meals={pet.meals.recent} total={pet.meals.total} />
        <FastForward setPet={setPet} />
      </div>
    </main>
  )
}

const CARE: { action: CareAction; label: string; gain: string; color: string; icon: ReactNode }[] = [
  {
    action: 'snack',
    label: 'Snack',
    gain: '+ Belly',
    color: '#ffb347',
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
        <rect x="4" y="6" width="16" height="12" rx="3" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <circle cx="9" cy="11" r="1.2" fill="currentColor" />
        <circle cx="15" cy="10" r="1.2" fill="currentColor" />
        <circle cx="12" cy="14" r="1.2" fill="currentColor" />
      </svg>
    ),
  },
  {
    action: 'charge',
    label: 'Charge',
    gain: '+ Battery',
    color: '#3be2ff',
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M13 2L5 13h6l-1 9 8-11h-6z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    action: 'play',
    label: 'Play',
    gain: '+ Mood',
    color: '#ff5d8f',
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path d="M4.5 9.5c5 1.5 10 1.5 15 0M4.5 14.5c5-1.5 10-1.5 15 0" fill="none" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    ),
  },
]

function CareActions({ setPet, setEmote }: { setPet: (p: PetView) => void; setEmote: (e: EmoteState) => void }) {
  const toast = useToast()
  const [pending, setPending] = useState<CareAction | null>(null)
  const pendingRef = useRef(false)

  const care = useCallback(
    async (action: CareAction) => {
      if (pendingRef.current) return
      pendingRef.current = true
      setPending(action)
      try {
        const res = await api.care(action)
        setPet(res.pet)
        setEmote({ kind: res.emote, at: Date.now() })
      } catch (err) {
        const e = err as ApiError
        if (e.status !== 401) toast({ tone: 'error', title: `Couldn't ${action}`, detail: e.message })
      } finally {
        pendingRef.current = false
        setPending(null)
      }
    },
    [setPet, setEmote, toast],
  )

  const shake = useShake(() => void care('play'), true)
  const [coarse, setCoarse] = useState(false)
  useEffect(() => {
    setCoarse(window.matchMedia?.('(pointer: coarse)').matches ?? false)
  }, [])

  return (
    <div className="mt-5">
      <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
        {CARE.map((c) => (
          <button
            key={c.action}
            type="button"
            className="care"
            style={{ '--care-color': c.color } as CSSProperties}
            onClick={() => void care(c.action)}
            disabled={pending !== null && pending !== c.action}
            aria-busy={pending === c.action}
          >
            <span style={{ color: c.color }} className="grid h-6 place-items-center">
              {pending === c.action ? <span className="spinner" aria-hidden="true" /> : c.icon}
            </span>
            <span>
              <span className="block text-[15px] font-semibold">{c.label}</span>
              <span className="block font-mono text-[11px] whitespace-nowrap text-muted">{c.gain}</span>
            </span>
          </button>
        ))}
      </div>
      {shake.supported && shake.needsPermission ? (
        <button type="button" className="btn btn-ghost mt-3 w-full text-[14px]" onClick={() => void shake.requestPermission()}>
          Enable shake to play
        </button>
      ) : shake.supported && coarse ? (
        <p className="mt-3 text-center text-[13px] text-dim">Shake your phone to play.</p>
      ) : null}
    </div>
  )
}

const HOURS = [1, 3, 6, 12, 24]

function FastForward({ setPet }: { setPet: (p: PetView) => void }) {
  const toast = useToast()
  const [hours, setHours] = useState(6)
  const [pending, setPending] = useState(false)

  async function go() {
    setPending(true)
    try {
      const res = await api.timeskip(hours)
      setPet(res.pet)
      toast({ tone: 'info', title: `Skipped ${hours} hour${hours === 1 ? '' : 's'}`, detail: 'Stats decayed like real time passed.' })
    } catch (err) {
      const e = err as ApiError
      if (e.status !== 401) toast({ tone: 'error', title: "Couldn't fast-forward", detail: e.message })
    } finally {
      setPending(false)
    }
  }

  return (
    <section aria-labelledby="ff-h" className="rounded-2xl border border-dashed border-line-strong p-4 sm:p-5">
      <h2 id="ff-h" className="eyebrow">
        Fast-forward time (demo)
      </h2>
      <p className="mt-1 text-[13px] text-dim">For judges: see how stats drop while you're away.</p>
      <div className="mt-3 flex gap-2">
        <label htmlFor="ff-hours" className="sr-only">
          Hours to skip
        </label>
        <select
          id="ff-hours"
          className="field !w-auto flex-1 tnum sm:flex-none sm:!w-32"
          value={hours}
          onChange={(e) => setHours(Number(e.target.value))}
        >
          {HOURS.map((h) => (
            <option key={h} value={h}>
              {h} hour{h === 1 ? '' : 's'}
            </option>
          ))}
        </select>
        <button type="button" className="btn btn-ghost" onClick={go} disabled={pending} aria-busy={pending}>
          {pending && <span className="spinner" aria-hidden="true" />}
          Fast-forward
        </button>
      </div>
    </section>
  )
}
