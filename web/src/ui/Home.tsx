import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { SLOT_FOR, type CareAction, type Emote, type Meal, type PetView, type PickupKind, type ZoneId } from '@shared/types'
import World from '../world/World'
import { ZONE_LABEL } from '../world/types'
import { useLive } from '../live/useLive'
import { useShake } from '../live/useShake'
import { api, ApiError, type User } from '../api'
import StatMeters from './Stats'
import LiveCard from './LivePanel'
import ChatPanel, { type Msg } from './ChatPanel'
import HatchCard from './Hatch'
import LeaderboardPanel from './Leaderboard'
import Sheet from './Sheet'
import { BuiltFrom, MealsLog } from './Diet'
import { ErrorBox, SLOT_LABEL, Spinner, STAGE_LABEL, useIsDesktop } from './common'
import { useToast } from './Toasts'
import { useLeaderboard } from './useLeaderboard'
import type { EmoteState } from './types'
import type { TomoCareAction, TomoPet, TomoPetExtras } from '../tomo'
import { CareSignatureCard, FieldNotesPanel, MemoryJarPanel, TinyWishCard } from './TomoPanels'

export type PetState = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ok'; pet: PetView }

const CARE_ZONES: readonly CareAction[] = ['snack', 'charge', 'play']
const CARE_BUTTONS: readonly TomoCareAction[] = ['snack', 'charge', 'play', 'soothe']
const isCare = (z: ZoneId | null): z is CareAction => !!z && (CARE_ZONES as readonly string[]).includes(z)
const CARE_LABEL: Record<TomoCareAction, string> = { snack: 'Feed', charge: 'Sunbeam', play: 'Static chase', soothe: 'Hush hum' }
const CARE_FULL: Record<TomoCareAction, string> = {
  snack: 'Moon-bean snack',
  charge: 'Sunbeam charge',
  play: 'Static chase',
  soothe: 'Hush hum',
}
const CARE_DONE: Record<TomoCareAction, string> = {
  snack: 'You were given a moon-bean snack.',
  charge: 'You rested in a warm sunbeam charge.',
  play: 'You chased static around the radio room.',
  soothe: 'A soft hush hum settled your signal.',
}
const PICKUP: Record<PickupKind, { stat: 'belly' | 'battery' | 'mood'; label: string; color: string; noun: string }> = {
  bolt: { stat: 'belly', label: 'Fullness', color: '#ffbf87', noun: 'moon-bean' },
  cell: { stat: 'battery', label: 'Energy', color: '#8ff5cf', noun: 'sunbeam mote' },
  gear: { stat: 'mood', label: 'Mood', color: '#b79cff', noun: 'static spark' },
}
// If the world never reports arrival (bot stuck), still do the care after this long.
const TRAVEL_TIMEOUT_MS = 9000
const EVENT_GAP_MS = 4000

function age(hours: number) {
  if (hours < 1) return '<1h'
  if (hours < 48) return `${Math.floor(hours)}h`
  return `${Math.floor(hours / 24)}d`
}

export default function Home({
  user,
  petState,
  reloadPet,
  setPet,
  emote,
  setEmote,
  boardOpen,
  onLogout,
}: {
  user: User
  petState: PetState
  reloadPet: () => void
  setPet: (p: PetView) => void
  emote: EmoteState
  setEmote: (e: EmoteState) => void
  boardOpen: boolean
  onLogout: () => void
}) {
  const toast = useToast()
  const desktop = useIsDesktop()
  const reduce = useReducedMotion()
  const board = useLeaderboard()
  const pet = petState.kind === 'ok' ? (petState.pet as TomoPet) : null
  const petRef = useRef(pet)
  petRef.current = pet

  const [zone, setZone] = useState<ZoneId | null>(null)
  const zoneRef = useRef<ZoneId | null>(null)
  const [travel, setTravel] = useState<{ zone: ZoneId; at: number } | null>(null)
  const [heading, setHeading] = useState<CareAction | null>(null)
  const headingRef = useRef<CareAction | null>(null)
  const travelTimer = useRef(0)
  const voiceZone = useRef<ZoneId | null>(null)
  const [busy, setBusy] = useState<TomoCareAction | null>(null)
  const busyRef = useRef(false)
  const [sheet, setSheet] = useState<'chat' | 'info' | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [chat, setChat] = useState<Msg[]>([])
  const [videoEl, setVideoEl] = useState<HTMLVideoElement | null>(null)

  // ---- live session ----
  const onLivePet = useCallback(
    ({ pet: next, emote: kind, meal }: { pet: PetView; emote?: Emote; meal?: Meal }) => {
      const prev = petRef.current
      setPet(next)
      if (kind) setEmote({ kind, at: Date.now(), color: meal?.color })
      if (meal) {
        const slot = SLOT_FOR[meal.category]
        const before = prev?.parts.find((p) => p.slot === slot)?.count ?? 0
        const after = next.parts.find((p) => p.slot === slot)?.count ?? 0
        toast({
          tone: meal.verdict === 'yum' ? 'meal' : 'yuck',
          color: meal.color,
          title: meal.verdict === 'yum' ? `Ate ${meal.item}` : `Yuck! ${meal.item}`,
          detail: after > before ? `${SLOT_LABEL[slot]} ${before === 0 ? 'grew' : 'got bigger'}` : undefined,
        })
      }
    },
    [setPet, setEmote, toast],
  )
  const onGoRef = useRef<(z: ZoneId) => void>(() => {})
  const live = useLive({
    onPet: onLivePet,
    onError: (m) => toast({ tone: 'error', title: 'Live session problem', detail: m }),
    onGo: (z) => onGoRef.current(z),
  })
  const liveActive = live.status === 'live' || live.status === 'connecting'
  const liveRef = useRef(live)
  liveRef.current = live

  const videoRefCb = useCallback(
    (el: HTMLVideoElement | null) => {
      live.videoRef.current = el
      setVideoEl(el)
    },
    [live.videoRef],
  )

  // At most one world event every 4 s, only while live.
  const lastEvent = useRef(0)
  const sendEvent = useCallback((text: string) => {
    const l = liveRef.current
    if (l.status !== 'live') return
    const now = Date.now()
    if (now - lastEvent.current < EVENT_GAP_MS) return
    lastEvent.current = now
    l.sendEvent(text)
  }, [])

  // ---- care ----
  const runCare = useCallback(
    async (action: TomoCareAction) => {
      if (busyRef.current) return
      busyRef.current = true
      setBusy(action)
      try {
        const res = await api.care(action)
        setPet(res.pet)
        setEmote({ kind: res.emote, at: Date.now() })
        sendEvent(CARE_DONE[action])
        void board.reload(true)
      } catch (err) {
        const e = err as ApiError
        if (e.status !== 401) {
          toast({
            tone: 'error',
            title: action === 'soothe' ? 'Hush hum is still tuning' : `Couldn't ${CARE_LABEL[action].toLowerCase()}`,
            detail: action === 'soothe' ? `${e.message} This care action is waiting for backend integration.` : e.message,
          })
        }
      } finally {
        busyRef.current = false
        setBusy(null)
      }
    },
    [setPet, setEmote, toast, sendEvent, board],
  )

  const clearHeading = () => {
    window.clearTimeout(travelTimer.current)
    headingRef.current = null
    setHeading(null)
  }

  const arrivedAt = useCallback(
    (z: ZoneId) => {
      if (headingRef.current && headingRef.current === z) {
        clearHeading()
        void runCare(z as CareAction)
      }
    },
    [runCare],
  )

  const requestCare = useCallback(
    (action: CareAction) => {
      if (zoneRef.current === action) {
        clearHeading()
        void runCare(action)
        return
      }
      headingRef.current = action
      setHeading(action)
      setTravel({ zone: action, at: Date.now() })
      window.clearTimeout(travelTimer.current)
      // Safety net only: act if the bot did reach the place but the arrive event was missed.
      // If the user drove somewhere else, drop the request instead of caring from afar.
      travelTimer.current = window.setTimeout(() => {
        if (zoneRef.current === action) arrivedAt(action)
        else if (headingRef.current === action) clearHeading()
      }, TRAVEL_TIMEOUT_MS)
    },
    [runCare, arrivedAt],
  )
  useEffect(() => () => window.clearTimeout(travelTimer.current), [])

  const pressCare = useCallback(
    (action: TomoCareAction) => {
      if (action === 'soothe') void runCare(action)
      else requestCare(action)
    },
    [runCare, requestCare],
  )

  const goLive = useCallback(() => {
    setTravel({ zone: 'live', at: Date.now() })
    void live.start({ camera: true })
  }, [live])

  onGoRef.current = (z: ZoneId) => {
    voiceZone.current = z
    if (isCare(z)) requestCare(z)
    else setTravel({ zone: z, at: Date.now() })
  }

  const onZoneChange = useCallback(
    (z: ZoneId | null) => {
      zoneRef.current = z
      setZone(z)
      if (!z) return
      sendEvent(voiceZone.current === z ? `You drove yourself to the ${ZONE_LABEL[z]}.` : `The owner drove you to the ${ZONE_LABEL[z]}.`)
      if (voiceZone.current === z) voiceZone.current = null
      arrivedAt(z)
    },
    [arrivedAt, sendEvent],
  )

  const onInteract = useCallback(
    (z: ZoneId) => {
      if (isCare(z)) {
        clearHeading()
        void runCare(z)
      } else if (z === 'live') {
        if (liveRef.current.status === 'live' || liveRef.current.status === 'connecting') liveRef.current.stop()
        else void liveRef.current.start({ camera: true })
      } else if (z === 'leaderboard') {
        window.location.hash = '#/leaderboard'
      }
    },
    [runCare],
  )

  const onPickup = useCallback(
    async (kind: PickupKind) => {
      const before = petRef.current?.stats[PICKUP[kind].stat]
      try {
        const res = await api.scavenge(kind)
        setPet(res.pet)
        const gain = before === undefined ? null : Math.round(res.pet.stats[PICKUP[kind].stat] - before)
        toast({
          tone: 'meal',
          color: PICKUP[kind].color,
          title: `+ ${PICKUP[kind].noun}${gain && gain > 0 ? ` · ${PICKUP[kind].label} +${gain}` : ''}`,
        })
        sendEvent(`You picked up a glowing ${PICKUP[kind].noun}.`)
      } catch (err) {
        const e = err as ApiError
        if (e.status !== 429 && e.status !== 401) toast({ tone: 'error', title: "Couldn't pick that up", detail: e.message })
      }
    },
    [setPet, toast, sendEvent],
  )

  const shake = useShake(() => void runCare('play'), !!pet && pet.stage !== 'egg')

  const closeSheet = useCallback(() => setSheet(null), [])
  const closeBoard = useCallback(() => {
    window.location.hash = '#/'
  }, [])

  const isEgg = pet?.stage === 'egg'
  const controlsEnabled = sheet !== 'chat' && !menuOpen

  // ---- hint ----
  let hint: ReactNode = null
  if (live.status === 'connecting') hint = `Waking ${pet?.name ?? 'your Voltbit'} up…`
  else if (live.status === 'live')
    hint = (
      <>
        Hold a small object up to the camera and ask: “Would you taste this?”
        <span className="block text-muted">Try saying: “Catch a sunbeam” or “Let’s chase the static”</span>
      </>
    )
  else if (heading) hint = `Heading to the ${ZONE_LABEL[heading]}…`
  else if (zone) {
    const verb = desktop ? 'press E or click' : 'tap'
    hint = isCare(zone)
      ? `At the ${ZONE_LABEL[zone]}: ${verb} ${CARE_LABEL[zone]}`
      : zone === 'live'
        ? `At the ${ZONE_LABEL[zone]}: ${verb} Wake the signal`
        : `At the ${ZONE_LABEL[zone]}: ${desktop ? 'press E' : 'tap the sign'} to see the brightest Voltbits`
  }

  const fade = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.3, ease: [0.23, 1, 0.32, 1] as const } }
  const showHud = !!pet && !isEgg

  return (
    <>
      <div className="fixed inset-0">
        <World
          mode="play"
          pet={pet}
          emote={emote}
          levelRef={live.petLevelRef}
          listening={live.status === 'live' && live.micOn}
          leaderboard={board.rows}
          videoEl={live.status === 'live' && live.cameraOn ? videoEl : null}
          travel={travel}
          onArrive={arrivedAt}
          onZoneChange={onZoneChange}
          onInteract={onInteract}
          onPickup={(k: PickupKind) => void onPickup(k)}
          onPoke={() => setEmote({ kind: 'jump', at: Date.now() })}
          controlsEnabled={controlsEnabled}
          className="size-full"
        />
      </div>

      <div className="hud pointer-events-none fixed inset-0 z-10">
        {/* top row */}
        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-3 md:p-6">
          <div className="flex min-w-0 flex-col gap-2">
            {showHud && pet ? (
              <div className="flex items-stretch gap-2">
                <PetChip pet={pet} onOpen={() => setSheet(sheet === 'info' ? null : 'info')} />
                {desktop && (
                  <div className="hud-panel pointer-events-auto flex gap-1 p-1.5">
                    <IconButton label="Signals" pressed={sheet === 'chat'} onClick={() => setSheet(sheet === 'chat' ? null : 'chat')} icon={<ChatIcon />} />
                    <IconButton label="Voltbit info" pressed={sheet === 'info'} onClick={() => setSheet(sheet === 'info' ? null : 'info')} icon={<InfoIcon />} />
                  </div>
                )}
              </div>
            ) : (
              <a href="#/" className="hud-panel pointer-events-auto px-3.5 py-2.5" aria-label="TOMO">
                <LogoMark />
              </a>
            )}
          </div>
          <div className="flex items-start gap-2">
            {showHud && pet && desktop && (
              <div className="hud-panel w-[360px] px-4 py-3">
                <StatMeters stats={pet.stats} extras={pet as TomoPetExtras} />
              </div>
            )}
            <Menu
              open={menuOpen}
              setOpen={setMenuOpen}
              user={user}
              canSkip={showHud}
              setPet={setPet}
              onLogout={onLogout}
            />
          </div>
        </div>

        {/* phone: stats strip + live card under the top row */}
        {!desktop && showHud && pet && (
          <div className="absolute inset-x-3 top-[104px] flex flex-col gap-2">
            <div className="hud-panel px-3.5 py-2.5">
              <StatMeters stats={pet.stats} extras={pet as TomoPetExtras} />
            </div>
            {liveActive && <LiveCard live={live} petName={pet.name} videoRef={videoRefCb} onGoLive={goLive} compact />}
            {liveActive && <Transcript lines={live.transcript} petName={pet.name} />}
          </div>
        )}

        {desktop && showHud && pet && liveActive && (
          <div className="absolute top-28 left-1/2 w-[440px] -translate-x-1/2">
            <Transcript lines={live.transcript} petName={pet.name} />
          </div>
        )}

        {/* loading / error / hatch */}
        {petState.kind === 'loading' && (
          <div className="absolute inset-x-0 bottom-10 flex justify-center">
            <div className="hud-panel px-4 py-3">
              <Spinner label="Finding your Voltbit" />
            </div>
          </div>
        )}
        {petState.kind === 'error' && (
          <div className="absolute inset-x-4 bottom-10 mx-auto max-w-[420px]">
            <div className="hud-panel pointer-events-auto p-1">
              <ErrorBox title="Couldn't load your Voltbit" message={petState.message} onRetry={reloadPet} />
            </div>
          </div>
        )}
        <AnimatePresence>
          {isEgg && (
            <motion.div
              key="hatch"
              {...fade}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: 16 }}
              className="absolute inset-x-4 bottom-6 flex justify-center md:bottom-10"
              style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
            >
              <HatchCard
                onHatched={(p) => {
                  setPet(p)
                  setEmote({ kind: 'hatch', at: Date.now() })
                }}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* bottom: hint + actions + live */}
        {showHud && pet && (
          <motion.div key="hud-bottom" {...fade} transition={{ ...fade.transition, delay: 0.25 }}>
            {desktop ? (
              <>
                {/* Centered; the world draws its key legend bottom-left (up to ~470px), so keep this bar narrow. */}
                <div className="absolute inset-x-0 bottom-6 flex flex-col items-center gap-3">
                  {hint && <HintPill>{hint}</HintPill>}
                  <div className="hud-panel pointer-events-auto flex items-stretch gap-2 p-2">
                    {CARE_BUTTONS.map((action) => (
                      <CareButton key={action} action={action} busy={busy} heading={heading} here={zone === action} onPress={pressCare} />
                    ))}
                  </div>
                </div>
                <div className="absolute right-6 bottom-6 w-[320px]">
                  <LiveCard live={live} petName={pet.name} videoRef={videoRefCb} onGoLive={goLive} compact={false} />
                </div>
              </>
            ) : (
              <>
                {hint && (
                  <div className="absolute inset-x-3 bottom-[156px] flex justify-center" style={{ marginBottom: 'env(safe-area-inset-bottom)' }}>
                    <HintPill>{hint}</HintPill>
                  </div>
                )}
                {/* Right-aligned so the world's joystick (bottom-left) stays clear. */}
                <div className="absolute right-3 bottom-3 flex w-[232px] flex-col gap-2" style={{ marginBottom: 'env(safe-area-inset-bottom)' }}>
                  <div className="flex gap-2">
                    {!liveActive && (
                      <button type="button" className="btn btn-primary pointer-events-auto flex-1 !px-3" onClick={goLive}>
                        Wake signal
                      </button>
                    )}
                    <IconButton label="Signals" pressed={sheet === 'chat'} onClick={() => setSheet(sheet === 'chat' ? null : 'chat')} icon={<ChatIcon />} square />
                    <IconButton label="Voltbit info" pressed={sheet === 'info'} onClick={() => setSheet(sheet === 'info' ? null : 'info')} icon={<InfoIcon />} square />
                  </div>
                  <div className="hud-panel pointer-events-auto grid grid-cols-4 gap-1.5 p-1.5">
                    {CARE_BUTTONS.map((action) => (
                      <CareButton key={action} action={action} busy={busy} heading={heading} here={zone === action} onPress={pressCare} small />
                    ))}
                  </div>
                </div>
              </>
            )}
          </motion.div>
        )}
        {showHud && shake.supported && shake.needsPermission && (
          <button
            type="button"
            className="btn btn-ghost pointer-events-auto absolute right-3 bottom-[204px] !min-h-10 text-[13px] md:hidden"
            onClick={() => void shake.requestPermission()}
          >
            Enable shake for static chase
          </button>
        )}
      </div>

      {pet && (
        <>
          <Sheet open={sheet === 'chat' && showHud} onClose={closeSheet} title={`Signal chat with ${pet.name}`}>
            <ChatPanel petName={pet.name} onPet={setPet} msgs={chat} setMsgs={setChat} />
          </Sheet>
          <Sheet open={sheet === 'info' && showHud} onClose={closeSheet} title="Voltbit info">
            <InfoBody pet={pet} />
          </Sheet>
        </>
      )}
      <Sheet open={boardOpen} onClose={closeBoard} title="The Listening Sky">
        <LeaderboardPanel state={board.state} onRetry={() => void board.reload()} me={user.username} />
      </Sheet>
    </>
  )
}

// ---------------------------------------------------------------- pieces

function LogoMark() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" className="block">
      <rect x="3" y="6" width="18" height="14" rx="5" fill="#ffbf87" />
      <path d="M12 6V2.8" stroke="#8ff5cf" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="12" cy="2" r="1.5" fill="#8ff5cf" />
      <circle cx="8.5" cy="12.5" r="1.8" fill="#071022" />
      <circle cx="15.5" cy="12.5" r="1.8" fill="#071022" />
      <path d="M8 17c1.2-1 2.4-1.5 4-1.5s2.8.5 4 1.5" fill="none" stroke="#071022" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M5 9.5c1-1.3 2-2 3.2-2.2M19 9.5c-1-1.3-2-2-3.2-2.2" fill="none" stroke="#071022" strokeWidth="1.1" strokeLinecap="round" opacity="0.55" />
    </svg>
  )
}

function PetChip({ pet, onOpen }: { pet: PetView; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      title={pet.personality.line}
      className="hud-panel group pointer-events-auto flex max-w-[min(360px,calc(100vw-90px))] items-center gap-3 py-2.5 pr-3 pl-3.5 text-left transition-transform duration-150 active:scale-[0.98]"
    >
      <span className="h-10 w-1 shrink-0 rounded-full bg-orange" aria-hidden="true" />
      <span className="min-w-0">
        <span className="eyebrow block">
          {STAGE_LABEL[pet.stage]} · age <span className="tnum">{age(pet.ageHours)}</span>
        </span>
        <span className="font-display block truncate text-[22px] leading-tight font-extrabold">{pet.name}</span>
        <span className="block truncate text-[13px] font-semibold text-orange">{pet.personality.archetype}</span>
      </span>
      <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" className="ml-1 shrink-0 text-muted">
        <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="sr-only">Open Voltbit info</span>
    </button>
  )
}

function Transcript({ lines, petName }: { lines: { id: number | string; who: 'user' | 'pet'; text: string }[]; petName: string }) {
  if (lines.length === 0) return null
  return (
    <ol aria-label="Live transcript" aria-live="polite" className="flex flex-col gap-1.5">
      {lines.slice(-3).map((t) => (
        <li
          key={t.id}
          className={`max-w-[90%] rounded-2xl px-3.5 py-2 text-[14px] leading-snug backdrop-blur ${
            t.who === 'pet' ? 'self-start rounded-bl-md bg-[#0f1a1c]/85 ring-1 ring-cyan/25' : 'self-end rounded-br-md bg-panel/85 text-muted ring-1 ring-line'
          }`}
        >
          <span className={`mr-1.5 font-mono text-[11px] tracking-[0.06em] uppercase ${t.who === 'pet' ? 'text-cyan' : 'text-dim'}`}>
            {t.who === 'pet' ? petName : 'You'}
          </span>
          {t.text}
        </li>
      ))}
    </ol>
  )
}

function HintPill({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="hud-panel max-w-[min(560px,100%)] px-4 py-2 text-center text-[14px] leading-snug">
      {children}
    </p>
  )
}

const CARE_ICON: Record<TomoCareAction, ReactNode> = {
  snack: (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="4" y="6" width="16" height="12" rx="3" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="9" cy="11" r="1.2" fill="currentColor" />
      <circle cx="15" cy="10" r="1.2" fill="currentColor" />
      <circle cx="12" cy="14" r="1.2" fill="currentColor" />
    </svg>
  ),
  charge: (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M13 2L5 13h6l-1 9 8-11h-6z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  ),
  play: (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M4.5 9.5c5 1.5 10 1.5 15 0M4.5 14.5c5-1.5 10-1.5 15 0" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  ),
  soothe: (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 12h2M7 9.5v5M11 6v12M15 8.5v7M19 11v2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  ),
}
const CARE_COLOR: Record<TomoCareAction, string> = { snack: '#ffbf87', charge: '#8ff5cf', play: '#b79cff', soothe: '#d9c8ff' }
const CARE_GAIN: Record<TomoCareAction, string> = { snack: '+ Fullness', charge: '+ Energy', play: '+ Mood', soothe: '+ Bond' }

function CareButton({
  action,
  busy,
  heading,
  here,
  onPress,
  small,
}: {
  action: TomoCareAction
  busy: TomoCareAction | null
  heading: CareAction | null
  here: boolean
  onPress: (a: TomoCareAction) => void
  small?: boolean
}) {
  const working = busy === action
  const going = heading === action
  return (
    <button
      type="button"
      className={`care !gap-1 ${small ? '!min-h-[60px] !px-2.5 !py-2' : '!min-h-[68px] w-[100px] !px-3.5 !py-2.5'} ${here ? '!border-[var(--care-color)]' : ''}`}
      style={{ '--care-color': CARE_COLOR[action] } as CSSProperties}
      onClick={() => onPress(action)}
      disabled={busy !== null && !working}
      aria-busy={working || going}
      aria-label={CARE_FULL[action]}
      title={CARE_FULL[action]}
    >
      <span style={{ color: CARE_COLOR[action] }} className="grid h-6 place-items-center">
        {working || going ? <span className="spinner" aria-hidden="true" /> : CARE_ICON[action]}
      </span>
      <span>
        <span className="block text-[15px] leading-tight font-semibold">{CARE_LABEL[action]}</span>
        {!small && <span className="block font-mono text-[11px] whitespace-nowrap text-muted">{going ? 'on the way' : CARE_GAIN[action]}</span>}
      </span>
    </button>
  )
}

function IconButton({ label, icon, onClick, pressed, square }: { label: string; icon: ReactNode; onClick: () => void; pressed: boolean; square?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pressed}
      aria-label={square ? label : undefined}
      className={`pointer-events-auto flex flex-col items-center justify-center gap-1 rounded-[12px] border text-[12px] font-medium transition-[transform,background-color,border-color] duration-150 active:scale-[0.96] ${
        square ? 'hud-panel size-11 !rounded-[12px]' : 'min-h-[60px] w-[68px]'
      } ${pressed ? 'border-orange/50 bg-orange/12 text-ink' : 'border-transparent text-muted'}`}
    >
      {icon}
      {!square && label}
    </button>
  )
}

function ChatIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  )
}
function InfoIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="4" y="4" width="16" height="16" rx="3" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8 9h8M8 12.5h8M8 16h5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

function InfoBody({ pet }: { pet: TomoPet }) {
  return (
    <div className="flex flex-col gap-7">
      <section>
        <p className="eyebrow">Personality</p>
        <p className="font-display mt-1 text-[22px] leading-tight font-bold text-orange">{pet.personality.archetype}</p>
        <p className="mt-1 text-[15px] text-muted">{pet.personality.line}</p>
      </section>
      <CareSignatureCard pet={pet} />
      <TinyWishCard pet={pet} />
      <BuiltFrom parts={pet.parts} />
      <MealsLog meals={pet.meals.recent} total={pet.meals.total} />
      <MemoryJarPanel pet={pet} />
      <FieldNotesPanel pet={pet} />
    </div>
  )
}

const HOURS = [1, 3, 6, 12, 24]

function Menu({
  open,
  setOpen,
  user,
  canSkip,
  setPet,
  onLogout,
}: {
  open: boolean
  setOpen: (o: boolean) => void
  user: User
  canSkip: boolean
  setPet: (p: PetView) => void
  onLogout: () => void
}) {
  const toast = useToast()
  const reduce = useReducedMotion()
  const [hours, setHours] = useState(6)
  const [pending, setPending] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const btn = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        btn.current?.focus()
      }
    }
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open, setOpen])

  async function skip() {
    setPending(true)
    try {
      const res = await api.timeskip(hours)
      setPet(res.pet)
      toast({ tone: 'info', title: `Skipped ${hours} hour${hours === 1 ? '' : 's'}`, detail: 'Fullness, Energy and Mood drifted as if time passed.' })
    } catch (err) {
      const e = err as ApiError
      if (e.status !== 401) toast({ tone: 'error', title: "Couldn't fast-forward", detail: e.message })
    } finally {
      setPending(false)
    }
  }

  return (
    <div ref={wrap} className="pointer-events-auto relative">
      <button
        ref={btn}
        type="button"
        className="hud-panel grid size-12 place-items-center text-ink transition-transform duration-150 active:scale-[0.96] md:size-[60px]"
        aria-expanded={open}
        aria-controls="hud-menu"
        aria-label="Menu"
        onClick={() => setOpen(!open)}
      >
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
          <path d="M2 4.5h14M2 9h14M2 13.5h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            id="hud-menu"
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: -4 }}
            transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
            style={{ transformOrigin: 'top right' }}
            className="hud-panel absolute top-[calc(100%+8px)] right-0 z-40 w-[280px] p-1.5"
          >
            <p className="px-3 pt-2 pb-1 text-[13px] text-dim">
              Signed in as <span className="text-muted">@{user.username}</span>
            </p>
            <a href="#/leaderboard" onClick={() => setOpen(false)} className="menu-item">
              The Listening Sky
            </a>
            {canSkip && (
              <div className="mt-1 rounded-[10px] border border-dashed border-line-strong p-3">
                <p className="eyebrow">Fast-forward time (demo)</p>
                <p className="mt-0.5 text-[12px] text-dim">See how Fullness, Energy and Mood drift while you're away.</p>
                <div className="mt-2 flex gap-2">
                  <label htmlFor="ff-hours" className="sr-only">
                    Hours to skip
                  </label>
                  <select id="ff-hours" className="field !min-h-11 !w-auto flex-1 !px-2.5 tnum" value={hours} onChange={(e) => setHours(Number(e.target.value))}>
                    {HOURS.map((h) => (
                      <option key={h} value={h}>
                        {h} hour{h === 1 ? '' : 's'}
                      </option>
                    ))}
                  </select>
                  <button type="button" className="btn btn-ghost !min-h-11 !px-3 text-[14px]" onClick={skip} disabled={pending} aria-busy={pending}>
                    {pending && <span className="spinner" aria-hidden="true" />}
                    Skip
                  </button>
                </div>
              </div>
            )}
            <button type="button" className="menu-item mt-1 w-full" onClick={onLogout}>
              Log out
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
