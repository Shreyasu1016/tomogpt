import { useCallback, useEffect, useState } from 'react'
import type { LeaderboardRow } from '@shared/types'
import { api, ApiError } from '../api'
import { ErrorBox, SLOT_LABEL, STAGE_LABEL, Swatch } from './common'

type State = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ok'; rows: LeaderboardRow[] }

export default function Leaderboard({ me }: { me: string | null }) {
  const [state, setState] = useState<State>({ kind: 'loading' })

  const load = useCallback(async () => {
    setState({ kind: 'loading' })
    try {
      const res = await api.leaderboard()
      setState({ kind: 'ok', rows: res.rows })
    } catch (err) {
      setState({ kind: 'error', message: (err as ApiError).message })
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <main className="safe-x safe-bottom mx-auto max-w-[880px]">
      <div className="flex items-center gap-3">
        <span className="hazard h-2.5 w-10 rounded-[3px]" aria-hidden="true" />
        <p className="eyebrow">Public leaderboard</p>
      </div>
      <h1 className="font-display text-balance mt-2 text-[32px] leading-tight font-extrabold sm:text-[40px]">Happiest bots in the yard</h1>
      <p className="mt-1 text-muted">Ranked by mood. Feed them well, play with them, keep them charged.</p>

      <div className="mt-6">
        {state.kind === 'loading' && (
          <ul className="flex flex-col gap-2" aria-busy="true" aria-label="Loading leaderboard">
            {[0, 1, 2, 3, 4].map((i) => (
              <li key={i} className="skeleton h-[76px]" />
            ))}
          </ul>
        )}
        {state.kind === 'error' && (
          <ErrorBox title="Couldn't load the leaderboard" message={state.message} onRetry={() => void load()} />
        )}
        {state.kind === 'ok' && state.rows.length === 0 && (
          <p className="rounded-2xl border border-dashed border-line-strong px-4 py-10 text-center text-muted">
            No bots have hatched yet. Be the first one on the board.
          </p>
        )}
        {state.kind === 'ok' && state.rows.length > 0 && (
          <ol className="panel divide-y divide-line overflow-hidden">
            {state.rows.map((r) => (
              <Row key={`${r.rank}-${r.owner}`} row={r} mine={me === r.owner} />
            ))}
          </ol>
        )}
      </div>
    </main>
  )
}

function Row({ row, mine }: { row: LeaderboardRow; mine: boolean }) {
  const mood = Math.max(0, Math.min(100, row.mood))
  const top = row.rank <= 3
  return (
    <li className={`grid grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3.5 sm:grid-cols-[44px_minmax(0,1.4fr)_minmax(0,1fr)_120px] sm:gap-x-4 sm:px-5 ${mine ? 'bg-orange/8' : ''}`}>
      <span className={`row-span-2 font-mono text-[15px] font-semibold tnum sm:row-span-1 ${top ? 'text-orange' : 'text-muted'}`}>
        {String(row.rank).padStart(2, '0')}
      </span>
      <div className="min-w-0">
        <p className="truncate font-semibold">
          {row.name}
          {mine && <span className="ml-2 font-mono text-[11px] tracking-[0.06em] text-orange uppercase">you</span>}
        </p>
        <p className="truncate text-[13px] text-muted">
          @{row.owner} · {STAGE_LABEL[row.stage] ?? row.stage}
        </p>
      </div>
      <div className="col-start-2 row-start-2 flex min-w-0 items-center gap-2 sm:col-start-3 sm:row-start-1">
        <span className="truncate text-[13px] text-ink">{row.archetype}</span>
        {row.parts.length > 0 && (
          <span className="flex shrink-0 gap-1" aria-label={`Parts: ${row.parts.map((p) => SLOT_LABEL[p.slot] ?? p.slot).join(', ')}`}>
            {row.parts.slice(0, 6).map((p) => (
              <span key={p.slot} title={`${SLOT_LABEL[p.slot] ?? p.slot}: ${p.lastItem}`}>
                <Swatch color={p.color} size={12} />
              </span>
            ))}
          </span>
        )}
      </div>
      <div className="col-start-3 row-span-2 row-start-1 flex w-[84px] flex-col items-end gap-1 sm:col-start-4 sm:row-span-1 sm:w-auto">
        <span className="font-mono text-[13px] text-pink tnum">{Math.round(mood)}</span>
        <div className="meter-track w-full" role="meter" aria-label="Mood" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(mood)}>
          <div className="meter-fill" style={{ transform: `scaleX(${mood / 100})`, background: 'var(--color-pink)' }} />
        </div>
      </div>
    </li>
  )
}
