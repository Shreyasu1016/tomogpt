import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Category, Slot, Stage } from '@shared/types'

export function Logo({ size = 'md' }: { size?: 'md' | 'lg' }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg
        width={size === 'lg' ? 30 : 24}
        height={size === 'lg' ? 30 : 24}
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect x="3" y="6" width="18" height="14" rx="5" fill="#ffbf87" />
        <path d="M12 6V2.8" stroke="#8ff5cf" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="12" cy="2" r="1.5" fill="#8ff5cf" />
        <circle cx="8.5" cy="12.5" r="1.8" fill="#071022" />
        <circle cx="15.5" cy="12.5" r="1.8" fill="#071022" />
        <path d="M8 17c1.2-1 2.4-1.5 4-1.5s2.8.5 4 1.5" fill="none" stroke="#071022" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
      <span
        className={`font-display font-extrabold leading-none whitespace-nowrap ${size === 'lg' ? 'text-[22px]' : 'text-[17px]'}`}
      >
        TOMO
      </span>
    </span>
  )
}

export function Spinner({ label }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-2.5 text-muted" role="status">
      <span className="spinner" aria-hidden="true" />
      {label && <span className="text-[13px]">{label}</span>}
    </span>
  )
}

export function ErrorBox({
  title,
  message,
  onRetry,
}: {
  title: string
  message: string
  onRetry?: () => void
}) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-xl border border-danger/30 bg-danger/8 p-4">
      <div>
        <p className="font-semibold">{title}</p>
        <p className="text-[13px] text-muted">{message}</p>
      </div>
      {onRetry && (
        <button type="button" className="btn btn-ghost" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  )
}

export function SectionHead({ id, label, right }: { id?: string; label: string; right?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 id={id} className="eyebrow">
        {label}
      </h2>
      {right}
    </div>
  )
}

/** Tween a number toward its target (for stat readouts). Skips the tween under reduced motion. */
export function useAnimatedNumber(target: number, ms = 700) {
  const [value, setValue] = useState(target)
  const fromRef = useRef(target)
  const valueRef = useRef(target)
  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduce) {
      valueRef.current = target
      setValue(target)
      return
    }
    fromRef.current = valueRef.current
    const start = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms)
      const eased = 1 - Math.pow(1 - t, 3)
      const v = fromRef.current + (target - fromRef.current) * eased
      valueRef.current = v
      setValue(v)
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return value
}

export const STAGE_LABEL: Record<Stage, string> = {
  egg: 'Signal cocoon',
  bitling: 'Little Voltbit',
  bot: 'Voltbit',
  mech: 'Radiant Voltbit',
}

export const SLOT_LABEL: Record<Slot, string> = {
  belly: 'Fullness core',
  antenna: 'Antenna',
  wings: 'Signal wings',
  eyes: 'Receiver eyes',
  scarf: 'Warm scarf',
  shield: 'Resonance shield',
  visor: 'Visor',
  badge: 'Memory badge',
}

const CATEGORY_NOUN: Record<Category, [string, string]> = {
  food: ['moon-bean snack', 'moon-bean snacks'],
  metal: ['metal trinket', 'metal trinkets'],
  paper: ['paper note', 'paper notes'],
  electronics: ['little gadget', 'little gadgets'],
  cloth: ['soft cloth', 'soft cloths'],
  plastic: ['plastic trinket', 'plastic trinkets'],
  glass: ['glass glint', 'glass glints'],
  other: ['curious object', 'curious objects'],
}

export function categoryCount(category: Category, count: number) {
  const [one, many] = CATEGORY_NOUN[category] ?? ['thing', 'things']
  return `${count} ${count === 1 ? one : many}`
}

const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto', style: 'short' })
export function relTime(iso: string, now = Date.now()) {
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return ''
  const s = Math.round((t - now) / 1000)
  const abs = Math.abs(s)
  if (abs < 45) return 'just now'
  if (abs < 3600) return rtf.format(Math.round(s / 60), 'minute')
  if (abs < 86400) return rtf.format(Math.round(s / 3600), 'hour')
  return rtf.format(Math.round(s / 86400), 'day')
}

export function Swatch({ color, size = 14 }: { color: string; size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block shrink-0 rounded-[4px] ring-1 ring-white/20 ring-inset"
      style={{ width: size, height: size, background: color }}
    />
  )
}

/** True at 768px and wider. The HUD is laid out for desktop first. */
export function useIsDesktop() {
  const query = '(min-width: 768px)'
  const [desktop, setDesktop] = useState(() => window.matchMedia?.(query).matches ?? true)
  useEffect(() => {
    const mq = window.matchMedia?.(query)
    if (!mq) return
    const on = () => setDesktop(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return desktop
}
