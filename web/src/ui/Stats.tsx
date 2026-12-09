import type { Stats } from '@shared/types'
import type { TomoPetExtras } from '../tomo'
import { useAnimatedNumber } from './common'

const METERS = [
  { key: 'belly', label: 'Fullness', color: '#ffbf87', low: 'Hungry' },
  { key: 'battery', label: 'Energy', color: '#8ff5cf', low: 'Low energy' },
  { key: 'mood', label: 'Mood', color: '#b79cff', low: 'Lonely' },
] as const

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)

export default function StatMeters({ stats, extras }: { stats: Stats; extras?: TomoPetExtras }) {
  const values: Record<(typeof METERS)[number]['key'], number> = {
    belly: num(extras?.fullness) ?? stats.belly,
    battery: num(extras?.energy) ?? stats.battery,
    mood: stats.mood,
  }
  const growth: { label: string; value: string }[] = []
  const bond = num(extras?.bond)
  const xp = num(extras?.xp)
  const stageLevel = num(extras?.stageLevel)
  const form = extras?.evolutionForm ?? extras?.stageName
  if (bond !== null) growth.push({ label: 'Bond', value: String(Math.round(bond)) })
  if (xp !== null) growth.push({ label: 'XP', value: String(Math.round(xp)) })
  if (stageLevel !== null || form) {
    growth.push({ label: 'Growth', value: `${stageLevel !== null ? `Lv ${Math.round(stageLevel)}` : 'Tuned'}${form ? ` · ${form}` : ''}` })
  }

  return (
    <div>
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        {METERS.map((m) => (
          <Meter key={m.key} label={m.label} color={m.color} low={m.low} value={values[m.key]} />
        ))}
      </div>
      {growth.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 border-t border-line pt-2">
          {growth.map((g) => (
            <span key={g.label} className="font-mono text-[11px] tracking-[0.06em] text-muted uppercase">
              {g.label} <span className="text-ink tnum">{g.value}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

function Meter({ label, color, low, value }: { label: string; color: string; low: string; value: number }) {
  const v = Math.max(0, Math.min(100, value))
  const shown = useAnimatedNumber(v)
  const warn = v < 25
  return (
    <div className={warn ? 'meter-warn' : undefined}>
      <div className="mb-1.5 flex items-baseline justify-between gap-1">
        <span className="eyebrow flex items-center gap-1.5">
          {warn && <span className="warn-dot size-1.5 rounded-full bg-danger" aria-hidden="true" />}
          <span className={warn ? 'text-danger' : undefined}>{warn ? low : label}</span>
        </span>
        <span className="font-mono text-[13px] font-medium tnum" style={{ color: warn ? 'var(--color-danger)' : color }}>
          {Math.round(shown)}
        </span>
      </div>
      <div
        className="meter-track"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(v)}
        aria-valuetext={`${Math.round(v)} of 100${warn ? `, ${low.toLowerCase()}` : ''}`}
      >
        <div
          className="meter-fill"
          style={{ transform: `scaleX(${v / 100})`, background: warn ? 'var(--color-danger)' : color }}
        />
      </div>
    </div>
  )
}
