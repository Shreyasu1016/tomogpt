import type { MutableRefObject } from 'react'
import type { Emote, LeaderboardRow, PetView, PickupKind, ZoneId } from '@shared/types'
export type { PickupKind, ZoneId }

export const ZONE_LABEL: Record<ZoneId, string> = {
  snack: 'Moon-bean nook',
  charge: 'Sunbeam window',
  play: 'Static-chase floor',
  live: 'Signal microphone',
  leaderboard: 'The Listening Sky',
}

export interface WorldProps {
  /** landing: slow cinematic camera over the radio room, no controls. play: the user drives the bot. */
  mode: 'landing' | 'play'
  /** null while loading. In landing mode a null pet shows a generic idle bot. stage 'egg' = egg in the radio room, no driving. */
  pet: PetView | null
  /** Play once each time `at` changes. */
  emote: { kind: Emote; at: number; color?: string } | null
  /** 0..1 loudness of the pet's voice, read every frame. */
  levelRef?: MutableRefObject<number>
  /** User's mic is open. */
  listening?: boolean
  /** Top bots, shown as small statues at the The Listening Sky. */
  leaderboard?: LeaderboardRow[]
  /** Live camera element. When set and playing, the Live screen billboard shows it as a video texture. */
  videoEl?: HTMLVideoElement | null
  /** Ask the bot to drive itself to a zone (e.g. HUD button pressed). Acts once each time `at` changes. */
  travel?: { zone: ZoneId; at: number } | null
  /** The bot arrived at the zone requested by `travel`. */
  onArrive?: (zone: ZoneId) => void
  /** The zone the bot is standing at changed (null = none). */
  onZoneChange?: (zone: ZoneId | null) => void
  /** User asked to use the current zone: pressed E / Enter, or clicked the zone's floating prompt or the zone object. */
  onInteract?: (zone: ZoneId) => void
  /** User clicked/tapped the bot itself. */
  onPoke?: () => void
  /** The bot drove over a glowing signal pickup (the World spawns and respawns them itself). */
  onPickup?: (kind: PickupKind) => void
  /** Turn off keyboard driving while the user types in an overlay input. */
  controlsEnabled?: boolean
  className?: string
}
