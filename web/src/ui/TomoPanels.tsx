import type { ReactNode } from 'react'
import type { FieldNote, MemoryJarEntry, TomoPet } from '../tomo'
import { relTime, SectionHead, Swatch } from './common'

function EmptyNote({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-line-strong px-4 py-5 text-center text-[14px] text-muted">
      {children}
    </p>
  )
}

function Panel({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id}>
      <SectionHead id={id} label={title} />
      {children}
    </section>
  )
}

function mixEntries(pet: TomoPet) {
  const raw = pet.careMix as unknown
  if (!raw || typeof raw !== 'object') return []
  return Object.entries(raw)
    .filter((entry): entry is [string, number] => typeof entry[1] === 'number' && Number.isFinite(entry[1]))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
}

export function CareSignatureCard({ pet }: { pet: TomoPet }) {
  const entries = mixEntries(pet)
  const max = Math.max(1, ...entries.map(([, v]) => v))
  return (
    <Panel id="care-signature-h" title="Care Signature">
      {pet.careSignature || entries.length > 0 ? (
        <div className="rounded-2xl border border-line bg-panel-2/60 p-4">
          {pet.careSignature && <p className="font-display text-[19px] leading-tight font-bold text-apricot">{pet.careSignature}</p>}
          {entries.length > 0 && (
            <ul className="mt-3 flex flex-col gap-2">
              {entries.map(([name, value]) => (
                <li key={name}>
                  <div className="mb-1 flex justify-between gap-3 font-mono text-[11px] tracking-[0.06em] uppercase">
                    <span className="text-muted">{name.replaceAll('_', ' ')}</span>
                    <span className="text-ink tnum">{Math.round(value)}</span>
                  </div>
                  <div className="meter-track">
                    <div className="meter-fill" style={{ transform: `scaleX(${Math.max(0.04, value / max)})`, background: 'var(--color-mint)' }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <EmptyNote>
          Care Signature will appear here when the growth backend connects. For now, TOMO only sees the classic fullness, energy and mood signals.
        </EmptyNote>
      )}
    </Panel>
  )
}

export function TinyWishCard({ pet }: { pet: TomoPet }) {
  const wish = pet.wish
  return (
    <Panel id="tiny-wish-h" title="Tiny Wish">
      {wish ? (
        <div className="rounded-2xl border border-apricot/20 bg-apricot/8 p-4">
          <p className="eyebrow !text-apricot">{wish.type.replaceAll('_', ' ')}</p>
          <p className="mt-2 text-[15px] leading-snug">{wish.copy}</p>
          <p className="mt-3 text-[12px] text-dim">
            expires <time dateTime={wish.expiresAt}>{relTime(wish.expiresAt)}</time>
          </p>
        </div>
      ) : (
        <EmptyNote>No tiny wish is glowing yet. When the backend wish field arrives, it will appear here without changing the room layout.</EmptyNote>
      )}
    </Panel>
  )
}

function memoryEntries(pet: TomoPet): { entries: MemoryJarEntry[]; provisional: boolean } {
  if (pet.memoryJar) return { entries: pet.memoryJar, provisional: false }
  return {
    provisional: true,
    entries: pet.meals.recent.slice(0, 5).map((meal) => ({
      id: meal.id,
      title: meal.item,
      copy: meal.verdict === 'yum' ? 'a bright taste memory' : 'a funny static grimace',
      at: meal.at,
    })),
  }
}

export function MemoryJarPanel({ pet }: { pet: TomoPet }) {
  const { entries, provisional } = memoryEntries(pet)
  return (
    <Panel id="memory-jar-h" title="Memory Jar">
      {entries.length > 0 ? (
        <div className="rounded-2xl border border-line bg-panel-2/50 p-3">
          <ul className="divide-y divide-line">
            {entries.map((entry) => (
              <li key={entry.id} className="flex items-start gap-3 py-2.5 first:pt-1 last:pb-1">
                <span className="mt-1 grid size-6 shrink-0 place-items-center rounded-full bg-mint/10 ring-1 ring-mint/25" aria-hidden="true">
                  <Swatch color="var(--color-mint)" size={8} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold">{entry.title}</p>
                  <p className="text-[13px] text-muted">{entry.copy}</p>
                </div>
                <time dateTime={entry.at} className="shrink-0 text-[12px] text-dim tnum">
                  {relTime(entry.at)}
                </time>
              </li>
            ))}
          </ul>
          {provisional && <p className="mt-2 border-t border-line pt-2 text-[12px] text-dim">Showing taste fragments already available in the room; deeper memories arrive with backend integration.</p>}
        </div>
      ) : (
        <EmptyNote>The Memory Jar is empty for now. Shared moments will be bottled here when memory data is available.</EmptyNote>
      )}
    </Panel>
  )
}

function notesFor(pet: TomoPet): { notes: FieldNote[]; provisional: boolean } {
  if (pet.fieldNotes) return { notes: pet.fieldNotes, provisional: false }
  const notes: FieldNote[] = []
  if (pet.lastSeenAt) {
    notes.push({ id: 'last-seen', title: 'Last signal sighted', copy: `${pet.name} was last heard ${relTime(pet.lastSeenAt)}.`, at: pet.lastSeenAt })
  }
  if (pet.hatchedAt) {
    notes.push({ id: 'first-signal', title: 'First signal', copy: `${pet.name} first answered the room ${relTime(pet.hatchedAt)}.`, at: pet.hatchedAt })
  }
  return { notes, provisional: true }
}

export function FieldNotesPanel({ pet }: { pet: TomoPet }) {
  const { notes, provisional } = notesFor(pet)
  return (
    <Panel id="field-notes-h" title="Field Notes · Between Visits">
      {notes.length > 0 ? (
        <div className="rounded-2xl border border-line bg-panel-2/50 p-3">
          <ul className="flex flex-col gap-2.5">
            {notes.slice(0, 5).map((note) => (
              <li key={note.id} className="rounded-xl bg-bg/35 px-3 py-2 ring-1 ring-line">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-[14px] font-semibold">{note.title}</p>
                  <time dateTime={note.at} className="shrink-0 font-mono text-[11px] text-dim tnum">
                    {relTime(note.at)}
                  </time>
                </div>
                <p className="mt-0.5 text-[13px] text-muted">{note.copy}</p>
              </li>
            ))}
          </ul>
          {provisional && <p className="mt-2 text-[12px] text-dim">These are provisional room notes; richer Between Visits entries depend on backend integration.</p>}
        </div>
      ) : (
        <EmptyNote>No field notes yet. When the backend records time away, TOMO will place quiet observations here.</EmptyNote>
      )}
    </Panel>
  )
}
