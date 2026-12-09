import {
  CATEGORIES,
  SLOT_FOR,
  type CareAction,
  type Category,
  type Emote,
  type Expression,
  type Meal,
  type Part,
  type Personality,
  type PickupKind,
  type Stage,
  type Stats,
} from '../../shared/types.ts'

import { canonicalCare, careEffect, decayStats, expressionForStats } from './tomo.ts'

export const clamp = (n: number) => Math.max(0, Math.min(100, n))

/** TOMO simulation rates: fullness -2.5/h, energy -1.8/h, mood -1.1/h plus neglect pressure. */
export function decay(stats: Stats, elapsedMs: number): Stats {
  return decayStats(stats, elapsedMs)
}

export function expressionFor(s: Stats): Expression {
  return expressionForStats(s)
}

export interface CareResult {
  stats: Stats
  emote: Emote
  note: string
}

export function applyCare(s: Stats, action: CareAction): CareResult {
  const canonical = canonicalCare(action)
  const result = careEffect(s, canonical)
  if (canonical === 'feed') {
    return result.edge === 'full'
      ? { stats: result.stats, emote: 'eat', note: 'Already round and humming, but it saved one crumb for later.' }
      : { stats: result.stats, emote: 'eat', note: 'A moon-bean snack cooled the tiny marching band.' }
  }
  if (canonical === 'charge') {
    return result.edge === 'charged'
      ? { stats: result.stats, emote: 'charge', note: 'Its cells were already full, so it glowed a little brighter anyway.' }
      : { stats: result.stats, emote: 'charge', note: 'A square of sunbeam folded itself into the battery.' }
  }
  if (canonical === 'play') {
    return result.edge === 'sleepy'
      ? { stats: result.stats, emote: 'play', note: 'Too tired for a full chase, it managed a sleepy shuffle and smiled anyway.' }
      : { stats: result.stats, emote: 'play', note: 'Static scattered everywhere while the zoom finally found somewhere to go.' }
  }
  return { stats: result.stats, emote: 'soothe', note: 'A wordless hush hum settled the room around its antennae.' }
}

export const PICKUP_EFFECT: Record<PickupKind, Partial<Stats>> = {
  bolt: { belly: 6 },
  cell: { battery: 8 },
  gear: { mood: 6 },
}

export function applyPickup(s: Stats, kind: PickupKind): Stats {
  const e = PICKUP_EFFECT[kind]
  return {
    belly: clamp(s.belly + (e.belly ?? 0)),
    battery: clamp(s.battery + (e.battery ?? 0)),
    mood: clamp(s.mood + (e.mood ?? 0)),
  }
}

// What eating one thing of each category does, when the bot likes it.
export const MEAL_EFFECT: Record<Category, Partial<Stats>> = {
  food: { belly: 22, mood: 4 },
  metal: { belly: 12, battery: 4, mood: 6 },
  paper: { belly: 8, mood: 6 },
  electronics: { battery: 28, mood: 4 },
  cloth: { mood: 14 },
  plastic: { belly: 6, mood: 2 },
  glass: { mood: 10 },
  other: { belly: 5, mood: 5 },
}

export function applyMeal(s: Stats, category: Category, verdict: 'yum' | 'yuck'): Stats {
  if (verdict === 'yuck') return { ...s, mood: clamp(s.mood - 8) }
  const e = MEAL_EFFECT[category]
  return {
    belly: clamp(s.belly + (e.belly ?? 0)),
    battery: clamp(s.battery + (e.battery ?? 0)),
    mood: clamp(s.mood + (e.mood ?? 0)),
  }
}

export const DEFAULT_COLOR: Record<Category, string> = {
  food: '#d9a25b',
  metal: '#b8bcc2',
  paper: '#efe6d2',
  electronics: '#3be2ff',
  cloth: '#c4513a',
  plastic: '#4aa3ff',
  glass: '#bfe9f2',
  other: '#ff7a1a',
}

export function normalizeMeal(args: Record<string, unknown>): { item: string; category: Category; color: string; verdict: 'yum' | 'yuck' } {
  const rawItem = typeof args.item === 'string' ? args.item : typeof args.name === 'string' ? args.name : ''
  const item = rawItem.replace(/\s+/g, ' ').trim().slice(0, 40) || 'mystery scrap'
  const rawCat = typeof args.category === 'string' ? args.category.toLowerCase().trim() : ''
  const category: Category = (CATEGORIES as readonly string[]).includes(rawCat) ? (rawCat as Category) : 'other'
  const rawColor = typeof args.color === 'string' ? args.color.trim() : ''
  const color = /^#[0-9a-f]{6}$/i.test(rawColor)
    ? rawColor.toLowerCase()
    : /^#[0-9a-f]{3}$/i.test(rawColor)
      ? ('#' + rawColor.slice(1).split('').map((c) => c + c).join('')).toLowerCase()
      : DEFAULT_COLOR[category]
  const verdict = args.verdict === 'yuck' ? 'yuck' : 'yum'
  return { item, category, color, verdict }
}

export function stageFor(hatched: boolean, yumMeals: number, careCount: number): Stage {
  if (!hatched) return 'egg'
  const xp = yumMeals * 2 + Math.min(careCount, 12)
  if (xp >= 20) return 'mech'
  if (xp >= 8) return 'bot'
  return 'bitling'
}

export function partsFrom(meals: Pick<Meal, 'category' | 'color' | 'verdict' | 'item' | 'at'>[]): Part[] {
  const bySlot = new Map<Category, Part>()
  // meals are expected oldest first so the latest color wins
  for (const m of meals) {
    if (m.verdict !== 'yum') continue
    const prev = bySlot.get(m.category)
    bySlot.set(m.category, {
      slot: SLOT_FOR[m.category],
      category: m.category,
      color: m.color,
      count: (prev?.count ?? 0) + 1,
      lastItem: m.item,
    })
  }
  return CATEGORIES.filter((c) => bySlot.has(c)).map((c) => bySlot.get(c)!)
}

const ARCHETYPE: Record<Category, { name: string; trait: string }> = {
  food: { name: 'Snack Furnace', trait: 'warm, greedy and always thinking about the next bite' },
  metal: { name: 'Iron Gut', trait: 'tough, clanky and proud of its scrap' },
  paper: { name: 'Paper Poet', trait: 'soft-spoken and a little dramatic' },
  electronics: { name: 'Live Wire', trait: 'hyper, buzzing and fast-talking' },
  cloth: { name: 'Cozy Rag', trait: 'cuddly, sleepy and gentle' },
  plastic: { name: 'Bouncy Polymer', trait: 'bubbly, silly and a bit fake-cheerful' },
  glass: { name: 'Glass Dreamer', trait: 'dreamy, poetic and easily wowed' },
  other: { name: 'Odd Collector', trait: 'curious and weird in a good way' },
}

export function personalityFor(parts: Part[], stats: Stats, recentCare: Record<CareAction, number>): Personality & { trait: string } {
  const total = parts.reduce((n, p) => n + p.count, 0)
  const neglected = stats.belly < 25 || stats.battery < 20 || stats.mood < 30
  const thriving = stats.mood >= 70 && !neglected
  const prefix = neglected ? 'Grumpy ' : thriving ? 'Sunny ' : ''
  if (total === 0) {
    return {
      archetype: `${prefix}Blank Slate`.trim(),
      trait: 'new, curious and a little unsure of itself',
      line: "It hasn't eaten anything real yet. It will become whatever you feed it.",
    }
  }
  const top = [...parts].sort((a, b) => b.count - a.count)[0]
  const a = ARCHETYPE[top.category]
  const careTop = (Object.entries(recentCare) as [CareAction, number][]).sort((x, y) => y[1] - x[1])[0]
  const careBit =
    careTop && careTop[1] > 0
      ? { snack: 'You feed it a lot', charge: 'You keep it charged', play: 'You play with it a lot', soothe: 'You soothe it often' }[careTop[0]]
      : 'You barely look after it lately'
  const moodBit = neglected ? 'so it is sulking right now' : thriving ? 'so it is in a great mood' : 'and it is doing okay'
  return {
    archetype: `${prefix}${a.name}`,
    trait: `${a.trait}${neglected ? ', and grumpy because it feels neglected' : ''}`,
    line: `Mostly eats ${top.category} (${top.count} of ${total}), so it's ${a.trait.split(',')[0]}. ${careBit}, ${moodBit}.`,
  }
}
