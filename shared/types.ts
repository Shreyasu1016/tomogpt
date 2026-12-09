// Shared contract between server and web. Keep in sync on both sides.

export const CATEGORIES = ['food', 'metal', 'paper', 'electronics', 'cloth', 'plastic', 'glass', 'other'] as const
export type Category = (typeof CATEGORIES)[number]

// Each category of thing the bot eats grows one body part.
export type Slot = 'belly' | 'antenna' | 'wings' | 'eyes' | 'scarf' | 'shield' | 'visor' | 'badge'
export const SLOT_FOR: Record<Category, Slot> = {
  food: 'belly',
  metal: 'antenna',
  paper: 'wings',
  electronics: 'eyes',
  cloth: 'scarf',
  plastic: 'shield',
  glass: 'visor',
  other: 'badge',
}

export type Stage = 'egg' | 'bitling' | 'bot' | 'mech'
export type Expression = 'happy' | 'neutral' | 'sad' | 'hungry' | 'tired'
export type Emote = 'eat' | 'yuck' | 'dance' | 'spin' | 'jump' | 'charge' | 'play' | 'hatch' | 'soothe'

export type CareSignature = 'unformed' | 'warmwired' | 'stormwired' | 'hushwired' | 'evenwire' | 'drift'
export type WishType = 'feed' | 'play' | 'charge' | 'soothe'
export type EvolutionForm = 'emberlight' | 'arcflash' | 'hushglow' | 'stillsheen'

export interface WishView {
  type: WishType
  copy: string
  createdAt: string
  expiresAt: string
}

export interface DiaryEntryView {
  id: number
  kind: 'staticcast' | 'night' | 'evolution' | 'welcome'
  body: string
  createdAt: string
}

export interface MemoryView {
  id: number
  fact: string
  createdAt: string
}

export interface CareMix {
  feed: number
  play: number
  charge: number
  soothe: number
}

// All stats are 0..100, higher is better. belly = how full it is.
export interface Stats {
  belly: number
  battery: number
  mood: number
}

export interface Part {
  slot: Slot
  category: Category
  color: string // hex like #c0c0c0
  count: number // how many things of this category it has eaten (part grows with it)
  lastItem: string
}

export interface Meal {
  id: number
  item: string
  category: Category
  color: string
  verdict: 'yum' | 'yuck'
  at: string // ISO time
}

export interface Personality {
  archetype: string // e.g. "Iron Gut"
  line: string // one short sentence about who it became and why
}

export interface PetView {
  id: number
  name: string
  owner: string
  species?: 'Voltbit'
  color?: string
  stage: Stage
  stageLevel?: 1 | 2 | 3 | 4
  stageName?: 'Hushling' | 'Chimelet' | 'Reverie' | 'Luminal'
  evolutionForm?: EvolutionForm | null
  stats: Stats
  // Canonical TOMO names. belly/battery remain as rendering aliases for the existing 3D client.
  fullness?: number
  energy?: number
  bond?: number
  xp?: number
  expression: Expression
  parts: Part[]
  personality: Personality
  careSignature?: CareSignature
  careMix?: CareMix
  wish?: WishView | null
  meals: { total: number; recent: Meal[] }
  hatchedAt: string | null
  ageHours: number
  lastSeenAt?: string
}

export interface LeaderboardRow {
  rank: number
  name: string
  owner: string
  stage: Stage
  mood: number
  archetype: string
  parts: Part[]
  happiness?: number
  careSignature?: CareSignature
  stageName?: string
  lastSeenAt?: string
}

export type CareAction = 'snack' | 'charge' | 'play' | 'soothe'

// Places in the open-world scrapyard. Care actions happen by going to a place.
export type ZoneId = 'snack' | 'charge' | 'play' | 'live' | 'leaderboard'
export const ZONES: readonly ZoneId[] = ['snack', 'charge', 'play', 'live', 'leaderboard']

// Glowing scrap lying around the yard. Driving over one collects it.
export type PickupKind = 'bolt' | 'cell' | 'gear'

// ---- Live voice WebSocket protocol (/api/live) ----
// Browser -> server
//   binary message: raw PCM16 little-endian mono 16 kHz mic audio
//   JSON text messages: ClientMsg
export type ClientMsg =
  | { type: 'frame'; data: string } // base64 JPEG, no data: prefix, ~1 fps max
  | { type: 'text'; text: string }
  | { type: 'mic_end' } // mic paused or muted
  | { type: 'event'; text: string } // something happened in the world (arrived at a place, picked up scrap); the pet may comment
// Server -> browser
//   binary message: raw PCM16 little-endian mono 24 kHz pet voice audio
//   JSON text messages: ServerMsg
export type ServerMsg =
  | { type: 'ready' }
  | { type: 'transcript'; who: 'user' | 'pet'; text: string } // incremental chunks, append them
  | { type: 'interrupted' } // user talked over the pet: flush queued playback now
  | { type: 'turn_complete' }
  | { type: 'pet'; pet: PetView; emote?: Emote; meal?: Meal }
  | { type: 'go'; zone: ZoneId } // the pet decided (by voice) to drive to a place: start world travel
  | { type: 'error'; message: string }
