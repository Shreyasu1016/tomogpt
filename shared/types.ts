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
export type Emote = 'eat' | 'yuck' | 'dance' | 'spin' | 'jump' | 'charge' | 'play' | 'hatch'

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
  stage: Stage
  stats: Stats
  expression: Expression
  parts: Part[]
  personality: Personality
  meals: { total: number; recent: Meal[] }
  hatchedAt: string | null
  ageHours: number
}

export interface LeaderboardRow {
  rank: number
  name: string
  owner: string
  stage: Stage
  mood: number
  archetype: string
  parts: Part[]
}

export type CareAction = 'snack' | 'charge' | 'play'

// ---- Live voice WebSocket protocol (/api/live) ----
// Browser -> server
//   binary message: raw PCM16 little-endian mono 16 kHz mic audio
//   JSON text messages: ClientMsg
export type ClientMsg =
  | { type: 'frame'; data: string } // base64 JPEG, no data: prefix, ~1 fps max
  | { type: 'text'; text: string }
  | { type: 'mic_end' } // mic paused or muted
// Server -> browser
//   binary message: raw PCM16 little-endian mono 24 kHz pet voice audio
//   JSON text messages: ServerMsg
export type ServerMsg =
  | { type: 'ready' }
  | { type: 'transcript'; who: 'user' | 'pet'; text: string } // incremental chunks, append them
  | { type: 'interrupted' } // user talked over the pet: flush queued playback now
  | { type: 'turn_complete' }
  | { type: 'pet'; pet: PetView; emote?: Emote; meal?: Meal }
  | { type: 'error'; message: string }
