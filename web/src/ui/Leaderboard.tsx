import type { LeaderboardRow } from '@shared/types'
import { ErrorBox, SLOT_LABEL, STAGE_LABEL, Swatch } from './common'
import type { BoardState } from './useLeaderboard'

function skyWeather(rows: LeaderboardRow[]) {
  if (rows.length === 0) return { label: 'quiet and unwritten', detail: 'No Voltbits have tuned in yet.' }
  const avg = rows.reduce((sum, row) => sum + row.mood, 0) / rows.length
  if (avg >= 80) return { label: 'clear and bright', detail: 'The strongest signals are ringing like little bells.' }
  if (avg >= 55) return { label: 'softly glowing', detail: 'A gentle band of Voltbit lights is drifting overhead.' }
  return { label: 'misty with static', detail: 'The sky is humming low. A little care will brighten it.' }
}

export default function LeaderboardPanel({
  state,
  onRetry,
  me,
}: {
  state: BoardState
  onRetry: () => void
  me: string | null
}) {
  const rows = state.kind === 'ok' ? state.rows : []
  const weather = skyWeather(rows)
  return (
    <div>
      <header className="relative overflow-hidden rounded-2xl border border-line bg-[#101832] p-5">
        <svg aria-hidden="true" className="absolute inset-0 size-full opacity-70" viewBox="0 0 360 150" preserveAspectRatio="none">
          <path d="M0 112C70 82 125 126 180 92C235 58 290 88 360 44" fill="none" stroke="#8ff5cf" strokeOpacity="0.24" strokeWidth="1.5" />
          <path d="M0 128C80 96 132 140 190 108C248 76 298 104 360 66" fill="none" stroke="#ffbf87" strokeOpacity="0.18" strokeWidth="1.5" />
          {[
            [28, 32, 1.8], [76, 54, 1.2], [122, 24, 1.5], [174, 46, 1.1], [224, 20, 1.7], [278, 42, 1.2], [330, 24, 1.9],
          ].map(([x, y, r]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill="#fff3d7" opacity="0.78" />
          ))}
        </svg>
        <div className="relative">
          <p className="eyebrow !text-mint">The Listening Sky</p>
          <h3 className="font-display mt-2 text-[28px] leading-tight font-extrabold text-balance">
            Tonight the sky is <span className="text-apricot">{weather.label}</span>
          </h3>
          <p className="mt-1 max-w-[42ch] text-[14px] text-muted">{weather.detail} Ranked by mood; only Voltbit names and public usernames are shown.</p>
        </div>
      </header>
      <div className="mt-5">
        {state.kind === 'loading' && (
          <ul className="flex flex-col gap-2" aria-busy="true" aria-label="Loading The Listening Sky">
            {[0, 1, 2, 3, 4].map((i) => (
              <li key={i} className="skeleton h-[68px]" />
            ))}
          </ul>
        )}
        {state.kind === 'error' && <ErrorBox title="Couldn't read The Listening Sky" message={state.message} onRetry={onRetry} />}
        {state.kind === 'ok' && state.rows.length === 0 && (
          <p className="rounded-2xl border border-dashed border-line-strong px-4 py-10 text-center text-muted">
            The sky is still dark. Hatch the first Voltbit and light it up.
          </p>
        )}
        {state.kind === 'ok' && state.rows.length > 0 && (
          <ol className="-mx-5 divide-y divide-line border-y border-line">
            {state.rows.map((r) => (
              <Row key={`${r.rank}-${r.owner}`} row={r} mine={me === r.owner} />
            ))}
          </ol>
        )}
      </div>
    </div>
  )
}

function Row({ row, mine }: { row: LeaderboardRow; mine: boolean }) {
  const mood = Math.max(0, Math.min(100, row.mood))
  const top = row.rank <= 3
  return (
    <li className={`grid grid-cols-[32px_minmax(0,1fr)_72px] items-center gap-x-3 gap-y-1 px-5 py-3 ${mine ? 'bg-apricot/8' : ''}`}>
      <span className={`row-span-2 font-mono text-[15px] font-semibold tnum ${top ? 'text-apricot' : 'text-muted'}`}>
        {String(row.rank).padStart(2, '0')}
      </span>
      <p className="truncate font-semibold">
        {row.name}
        <span className="font-normal text-muted"> · @{row.owner}</span>
        {mine && <span className="ml-2 font-mono text-[11px] tracking-[0.06em] text-apricot uppercase">you</span>}
      </p>
      <div className="row-span-2 flex flex-col items-end gap-1">
        <span className="font-mono text-[13px] text-violet tnum">{Math.round(mood)}</span>
        <div className="meter-track w-full" role="meter" aria-label="Mood" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(mood)}>
          <div className="meter-fill" style={{ transform: `scaleX(${mood / 100})`, background: 'var(--color-violet)' }} />
        </div>
      </div>
      <div className="col-start-2 flex min-w-0 items-center gap-2 text-[13px]">
        <span className="shrink-0 text-dim">{STAGE_LABEL[row.stage] ?? row.stage}</span>
        <span className="truncate text-ink">{row.archetype}</span>
        {row.parts.length > 0 && (
          <span className="flex shrink-0 gap-1" aria-label={`Signal parts: ${row.parts.map((p) => SLOT_LABEL[p.slot] ?? p.slot).join(', ')}`}>
            {row.parts.slice(0, 6).map((p) => (
              <span key={p.slot} title={`${SLOT_LABEL[p.slot] ?? p.slot}: ${p.lastItem}`}>
                <Swatch color={p.color} size={11} />
              </span>
            ))}
          </span>
        )}
      </div>
    </li>
  )
}
