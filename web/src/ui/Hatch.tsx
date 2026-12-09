import { useState, type FormEvent } from 'react'
import type { PetView } from '@shared/types'
import PetStage from '../pet/PetStage'
import { api, ApiError } from '../api'
import type { EmoteState } from './types'

export default function Hatch({
  pet,
  emote,
  onHatched,
}: {
  pet: PetView
  emote: EmoteState
  onHatched: (pet: PetView) => void
}) {
  const [name, setName] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const trimmed = name.trim()

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!trimmed) {
      setError('Give it a name first.')
      return
    }
    setPending(true)
    setError(null)
    try {
      const res = await api.hatch(trimmed)
      onHatched(res.pet)
    } catch (err) {
      setError((err as ApiError).message)
      setPending(false)
    }
  }

  return (
    <main className="safe-x safe-bottom mx-auto flex max-w-[560px] flex-col items-center pt-2 text-center">
      <p className="eyebrow">Bay 01 · Incubator</p>
      <h1 className="font-display text-balance mt-2 text-[32px] leading-tight font-extrabold sm:text-[40px]">
        Your scrap egg is warm
      </h1>
      <p className="mt-2 max-w-[36ch] text-muted">
        Something inside is tapping. Name it and crack it open.
      </p>

      <div className="pegboard panel relative mt-6 h-[46dvh] max-h-[460px] min-h-[280px] w-full overflow-hidden">
        <PetStage pet={pet} emote={emote} className="absolute inset-0" />
      </div>

      <form onSubmit={submit} noValidate className="mt-6 flex w-full flex-col gap-3 sm:flex-row">
        <label htmlFor="hatch-name" className="sr-only">
          Bot name
        </label>
        <input
          id="hatch-name"
          className="field flex-1"
          placeholder="Name your bot, e.g. Tinku"
          maxLength={16}
          autoComplete="off"
          value={name}
          onChange={(e) => {
            setName(e.target.value)
            if (error) setError(null)
          }}
          aria-invalid={!!error}
          aria-describedby="hatch-msg"
        />
        <button type="submit" className="btn btn-primary sm:w-40" disabled={pending} aria-busy={pending}>
          {pending && <span className="spinner !border-black/20 !border-t-black/70" aria-hidden="true" />}
          {pending ? 'Hatching' : 'Hatch'}
        </button>
      </form>
      <p id="hatch-msg" role={error ? 'alert' : undefined} className={`mt-2 self-start text-[13px] ${error ? 'text-danger' : 'text-dim'}`}>
        {error ?? `${trimmed.length}/16 characters`}
      </p>
    </main>
  )
}
