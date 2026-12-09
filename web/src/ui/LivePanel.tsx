import { useEffect, useRef } from 'react'
import type { useLive } from '../live/useLive'

type Live = ReturnType<typeof useLive>

export default function LivePanel({ live, petName }: { live: Live; petName: string }) {
  const { status, error, micOn, cameraOn, cameraError, videoRef, transcript, petSpeaking } = live
  const isLive = status === 'live'
  const active = status === 'live' || status === 'connecting'
  const listRef = useRef<HTMLOListElement>(null)

  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [transcript])

  return (
    <section aria-labelledby="live-h" className="panel rivets overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2.5">
          {isLive ? (
            <span className="rec-dot" aria-hidden="true" />
          ) : (
            <span className="size-2 rounded-full bg-dim" aria-hidden="true" />
          )}
          <h2 id="live-h" className="eyebrow !text-ink">
            {isLive ? 'Live now' : status === 'connecting' ? 'Connecting' : 'Live feeding'}
          </h2>
        </div>
        {active && (
          <button type="button" className="btn btn-ghost !min-h-9 !px-3.5 text-[14px]" onClick={() => live.stop()}>
            End
          </button>
        )}
      </div>

      <div className="p-4 sm:p-5">
        {!active && (
          <div>
            <p className="font-display text-[22px] leading-tight font-bold">Show {petName} some junk</p>
            <p className="mt-1.5 text-[14px] text-muted">
              Talk to it out loud and hold real objects up to your camera. It decides yum or yuck, eats it and grows a
              part.
            </p>
            {status === 'error' && (
              <p role="alert" className="mt-3 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-[14px]">
                {error || 'Live session dropped.'} Check mic and camera permissions, then try again.
              </p>
            )}
            <button type="button" className="btn btn-primary mt-4 w-full sm:w-auto" onClick={() => live.start({ camera: true })}>
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                <rect x="1" y="4" width="10" height="8" rx="2" fill="currentColor" />
                <path d="M11.5 7l3.5-2v6l-3.5-2z" fill="currentColor" />
              </svg>
              {status === 'error' ? 'Try again' : 'Go live'}
            </button>
          </div>
        )}

        {active && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-2">
              <SensorToggle label="Mic" on={micOn} disabled={!isLive} onToggle={() => live.setMicOn(!micOn)} />
              <SensorToggle label="Camera" on={cameraOn} disabled={!isLive} onToggle={() => live.setCameraOn(!cameraOn)} />
            </div>

            <div className="grid grid-cols-[112px_1fr] items-start gap-3 sm:grid-cols-[148px_1fr] sm:gap-4">
              <div className="relative aspect-[3/4] overflow-hidden rounded-xl border border-line bg-[#0b0a08]">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`size-full -scale-x-100 object-cover ${cameraOn && !cameraError ? '' : 'invisible'}`}
                />
                {(!cameraOn || cameraError) && (
                  <div className="absolute inset-0 grid place-items-center p-2 text-center text-[12px] leading-snug text-muted">
                    {cameraError ? cameraError : 'Camera off'}
                  </div>
                )}
                {status === 'connecting' && (
                  <div className="absolute inset-0 grid place-items-center bg-black/50">
                    <span className="spinner" aria-hidden="true" />
                  </div>
                )}
              </div>
              <div className="min-w-0">
                <p className="text-[14px] font-medium">
                  {status === 'connecting'
                    ? `Waking ${petName} up…`
                    : petSpeaking
                      ? `${petName} is talking…`
                      : 'Hold an object up to the camera and say: “Want to eat this?”'}
                </p>
                <ol
                  ref={listRef}
                  aria-label="Live transcript"
                  aria-live="polite"
                  className="scroll-thin mt-2 flex max-h-[180px] flex-col gap-1.5 overflow-y-auto pr-1 text-[14px]"
                >
                  {transcript.length === 0 && <li className="text-dim">Transcript shows up here.</li>}
                  {transcript.map((t) => (
                    <li key={t.id} className={t.who === 'pet' ? 'text-ink' : 'text-muted'}>
                      <span className={`mr-1.5 font-mono text-[11px] tracking-[0.06em] uppercase ${t.who === 'pet' ? 'text-cyan' : 'text-dim'}`}>
                        {t.who === 'pet' ? petName : 'You'}
                      </span>
                      {t.text}
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        )}

        <p className="mt-4 flex gap-2 border-t border-line pt-3 text-[12px] leading-relaxed text-dim">
          <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" className="mt-0.5 shrink-0">
            <path d="M8 1l6 2.5v4C14 11 11.5 14 8 15 4.5 14 2 11 2 7.5v-4z" fill="none" stroke="currentColor" strokeWidth="1.4" />
          </svg>
          Camera frames and audio go to Gemini through our server for this moment only. Nothing is recorded or saved.
        </p>
      </div>
    </section>
  )
}

function SensorToggle({
  label,
  on,
  disabled,
  onToggle,
}: {
  label: string
  on: boolean
  disabled: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={onToggle}
      className={`btn !min-h-10 !gap-2 !rounded-full !px-3.5 text-[13px] ${
        on ? 'border-danger/40 bg-danger/12 text-ink' : 'btn-ghost !text-muted'
      }`}
    >
      {on ? <span className="rec-dot" aria-hidden="true" /> : <span className="size-2 rounded-full border border-dim" aria-hidden="true" />}
      {label} {on ? 'on' : 'off'}
    </button>
  )
}
