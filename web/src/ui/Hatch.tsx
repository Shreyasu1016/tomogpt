import { useState, type FormEvent } from 'react'
import type { PetView } from '@shared/types'
import { api, ApiError } from '../api'

/** Bottom card over the world while the pet is still an egg. */
export default function HatchCard({ onHatched }: { onHatched: (pet: PetView) => void }) {
  const [name, setName] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const trimmed = name.trim()

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!trimmed) {
      setError('Give your Voltbit a name first.')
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
    <section aria-labelledby="hatch-h" className="hud-panel rivets pointer-events-auto w-full max-w-[480px] p-5 text-center sm:p-6">
      <p className="eyebrow">Radio room · Signal cradle</p>
      <h1 id="hatch-h" className="font-display mt-2 text-[28px] leading-tight font-extrabold text-balance">
        A signal cocoon is glowing
      </h1>
      <p className="mt-1 text-[15px] text-muted">A tiny Voltbit frequency is gathering inside. Name it and let it tune in.</p>
      <form onSubmit={submit} noValidate className="mt-5 flex flex-col gap-3 sm:flex-row">
        <label htmlFor="hatch-name" className="sr-only">
          Voltbit name
        </label>
        <input
          id="hatch-name"
          className="field flex-1"
          placeholder="Name your Voltbit, e.g. Noor"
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
        <button type="submit" className="btn btn-primary sm:w-36" disabled={pending} aria-busy={pending}>
          {pending && <span className="spinner !border-black/20 !border-t-black/70" aria-hidden="true" />}
          {pending ? 'Tuning in' : 'Tune in'}
        </button>
      </form>
      <p id="hatch-msg" role={error ? 'alert' : undefined} className={`mt-2 text-left text-[13px] ${error ? 'text-danger' : 'text-dim'}`}>
        {error ?? `${trimmed.length}/16 characters`}
      </p>
    </section>
  )
}
