import type postgres from 'postgres'
import { sql } from '../db/client.ts'
import type { CareAction, Category, Emote, LeaderboardRow, Meal, MemoryView, PetView, PickupKind, Stats, WishType } from '../../shared/types.ts'
import { applyCare, applyMeal, applyPickup, expressionFor, partsFrom, personalityFor, stageFor } from './logic.ts'
import {
  canonicalCare,
  careEffect,
  decayStats,
  formFor,
  happiness,
  nightTransmissionFor,
  numericStage,
  signatureFor,
  staticcastFor,
  wishCopy,
  wishFor,
  type CanonicalCare,
  type CareSignature,
} from './tomo.ts'

export interface PetRow {
  id: number
  user_id: number
  name: string | null
  species: string
  color: string
  belly: number
  battery: number
  mood: number
  fullness: number
  energy: number
  bond: number
  xp: number
  stage: number
  evolution_form: string | null
  wish_type: string
  wish_created_at: Date
  stats_at: Date
  last_tick_at: Date
  last_seen_at: Date
  hatched_at: Date | null
  created_at: Date
  owner: string
}

type Tx = typeof sql | postgres.TransactionSql

const PET_COLS = sql`p.id, p.user_id, p.name, p.species, p.color, p.belly, p.battery, p.mood,
  p.fullness, p.energy, p.bond, p.xp, p.stage, p.evolution_form, p.wish_type, p.wish_created_at,
  p.stats_at, p.last_tick_at, p.last_seen_at, p.hatched_at, p.created_at, coalesce(u.display_name, u.username) as owner`

const CANONICAL: CanonicalCare[] = ['feed', 'play', 'charge', 'soothe']
const asCanonical = (a: string): CanonicalCare => (a === 'snack' ? 'feed' : CANONICAL.includes(a as CanonicalCare) ? (a as CanonicalCare) : 'feed')
const HOUR = 3_600_000
const stageNames = ['Hushling', 'Chimelet', 'Reverie', 'Luminal'] as const

export function currentStats(p: PetRow, now = Date.now()): Stats {
  const stored = { belly: p.fullness, battery: p.energy, mood: p.mood }
  if (!p.hatched_at) return stored
  return decayStats(stored, now - new Date(p.last_tick_at).getTime())
}

async function careCounts(petId: number, tx: Tx = sql) {
  const rows = await tx<{ action: string; recent: number; total: number; last_at: Date | null }[]>`
    select action,
      count(*) filter (where created_at > now() - interval '72 hours')::int as recent,
      count(*)::int as total,
      max(created_at) as last_at
    from care_events where pet_id = ${petId} group by action`
  const counts: Record<CanonicalCare, number> = { feed: 0, play: 0, charge: 0, soothe: 0 }
  let total = 0
  let lastAt: Date | null = null
  for (const row of rows) {
    const action = asCanonical(row.action)
    counts[action] += row.recent
    total += row.total
    if (row.last_at && (!lastAt || row.last_at > lastAt)) lastAt = row.last_at
  }
  return { counts, total, lastAt }
}

export function currentSignature(p: PetRow, stats: Stats, counts: Record<CanonicalCare, number>, lastCareAt: Date | null, now = Date.now()): CareSignature {
  const hoursSinceCare = lastCareAt ? (now - lastCareAt.getTime()) / HOUR : Number.POSITIVE_INFINITY
  return signatureFor(counts, stats, hoursSinceCare)
}

export function effectiveWish(p: PetRow, stats: Stats, signature: CareSignature, now = Date.now()) {
  if (!p.hatched_at) return null
  let type = asCanonical(p.wish_type || 'feed')
  let createdAt = new Date(p.wish_created_at)
  if (now - createdAt.getTime() > 12 * HOUR) {
    const old = type
    type = wishFor(stats, signature, old)
    createdAt = new Date(now)
  }
  return { type, copy: wishCopy[type], createdAt: createdAt.toISOString(), expiresAt: new Date(createdAt.getTime() + 12 * HOUR).toISOString() }
}

export async function createPet(userId: number) {
  await sql`insert into pets (user_id) values (${userId}) on conflict (user_id) do nothing`
}

export async function petForUser(userId: number, tx: Tx = sql, lock = false): Promise<PetRow | null> {
  const rows = lock
    ? await tx<PetRow[]>`select ${PET_COLS} from pets p join users u on u.id = p.user_id where p.user_id = ${userId} for update of p`
    : await tx<PetRow[]>`select ${PET_COLS} from pets p join users u on u.id = p.user_id where p.user_id = ${userId}`
  return rows[0] ?? null
}

interface MealRow {
  id: number
  item: string
  category: Category
  color: string
  verdict: 'yum' | 'yuck'
  created_at: Date
}
const toMeal = (m: MealRow): Meal => ({ id: m.id, item: m.item, category: m.category, color: m.color, verdict: m.verdict, at: m.created_at.toISOString() })

export async function viewOf(p: PetRow, tx: Tx = sql, now = Date.now()): Promise<PetView> {
  const [meals, care] = await Promise.all([
    tx<MealRow[]>`select id, item, category, color, verdict, created_at from meals where pet_id = ${p.id} order by created_at asc, id asc`,
    careCounts(p.id, tx),
  ])
  const stats = currentStats(p, now)
  const parts = partsFrom(meals.map(toMeal))
  const recentCare: Record<CareAction, number> = { snack: care.counts.feed, charge: care.counts.charge, play: care.counts.play, soothe: care.counts.soothe }
  const yum = meals.filter((m) => m.verdict === 'yum').length
  const signature = currentSignature(p, stats, care.counts, care.lastAt, now)
  const stageLevel = Math.max(1, Math.min(4, p.stage)) as 1 | 2 | 3 | 4
  return {
    id: p.id,
    name: p.name ?? 'Unhatched Voltbit',
    owner: p.owner,
    species: 'Voltbit',
    color: p.color,
    stage: stageFor(!!p.hatched_at, yum, care.total),
    stageLevel,
    stageName: stageNames[stageLevel - 1],
    evolutionForm: (p.evolution_form as PetView['evolutionForm']) ?? null,
    stats,
    fullness: stats.belly,
    energy: stats.battery,
    bond: Math.round(p.bond),
    xp: p.xp,
    expression: expressionFor(stats),
    parts,
    personality: personalityFor(parts, stats, recentCare),
    careSignature: signature,
    careMix: care.counts,
    wish: effectiveWish(p, stats, signature, now),
    meals: { total: meals.length, recent: meals.slice(-8).reverse().map(toMeal) },
    hatchedAt: p.hatched_at ? p.hatched_at.toISOString() : null,
    ageHours: p.hatched_at ? Math.max(0, Math.round(((now - p.hatched_at.getTime()) / HOUR) * 10) / 10) : 0,
    lastSeenAt: p.last_seen_at.toISOString(),
  }
}

export async function promptFacts(p: PetRow) {
  const view = await viewOf(p)
  const { trait } = personalityFor(view.parts, view.stats, { snack: view.careMix!.feed, charge: view.careMix!.charge, play: view.careMix!.play, soothe: view.careMix!.soothe })
  const memories = await listMemories(p.id, 8)
  const history = await recentChat(p.id, 8)
  return { view, trait, memories, history }
}

async function saveVitals(tx: Tx, petId: number, s: Stats, extra: { bond?: number; xp?: number; stage?: number; form?: string | null; wish?: WishType; wishAt?: Date } = {}) {
  await tx`
    update pets set
      fullness = ${s.belly}, energy = ${s.battery}, mood = ${s.mood},
      belly = ${s.belly}, battery = ${s.battery},
      bond = coalesce(${extra.bond ?? null}::real, bond),
      xp = coalesce(${extra.xp ?? null}::int, xp),
      stage = coalesce(${extra.stage ?? null}::int, stage),
      evolution_form = coalesce(${extra.form ?? null}::text, evolution_form),
      wish_type = coalesce(${extra.wish ?? null}::text, wish_type),
      wish_created_at = coalesce(${extra.wishAt ?? null}::timestamptz, wish_created_at),
      stats_at = now(), last_tick_at = now(), updated_at = now()
    where id = ${petId}`
}

export class PetError extends Error {
  constructor(public status: 400 | 404 | 409, message: string) {
    super(message)
  }
}

export async function hatch(userId: number, name: string, color = 'mint'): Promise<PetView> {
  return sql.begin(async (tx) => {
    const p = await petForUser(userId, tx, true)
    if (!p) throw new PetError(404, 'No pet found')
    if (p.hatched_at) throw new PetError(409, 'Already hatched')
    await tx`update pets set name = ${name}, color = ${color}, hatched_at = now(), stats_at = now(), last_tick_at = now(), last_seen_at = now(),
      fullness = 78, energy = 82, mood = 74, belly = 78, battery = 82, bond = 12, xp = 0, stage = 1,
      wish_type = 'feed', wish_created_at = now(), updated_at = now() where id = ${p.id}`
    await tx`insert into diary_entries (pet_id, kind, body) values (${p.id}, 'welcome', ${`${name} woke beneath the radio dial for the first time and decided the room was worth keeping warm.`})`
    const fresh = (await petForUser(userId, tx))!
    return viewOf(fresh, tx)
  })
}

export async function care(userId: number, action: CareAction): Promise<{ pet: PetView; emote: Emote; note: string; wishGranted: boolean }> {
  return sql.begin(async (tx) => {
    const p = await petForUser(userId, tx, true)
    if (!p) throw new PetError(404, 'No pet found')
    if (!p.hatched_at) throw new PetError(409, 'Hatch your Voltbit first')
    const canonical = canonicalCare(action)
    const before = currentStats(p)
    const existingCare = await careCounts(p.id, tx)
    const sigBefore = currentSignature(p, before, existingCare.counts, existingCare.lastAt)
    const activeWish = effectiveWish(p, before, sigBefore)
    const res = applyCare(before, action)
    const effect = careEffect(before, canonical)
    const wishGranted = !!activeWish && activeWish.type === canonical
    const bond = Math.min(100, p.bond + effect.bond + (wishGranted ? 4 : 0))
    const xp = p.xp + effect.xp + (wishGranted ? 10 : 0)
    await tx`insert into care_events (pet_id, action) values (${p.id}, ${canonical})`
    const counts = { ...existingCare.counts, [canonical]: existingCare.counts[canonical] + 1 }
    const signature = signatureFor(counts, res.stats, 0)
    const stage = numericStage(xp, signature, res.stats, p.stage, p.evolution_form)
    const evolutionForm = stage === 4 ? (p.evolution_form ?? formFor(signature)) : p.evolution_form
    const nextWish = wishGranted ? wishFor(res.stats, signature, canonical) : activeWish?.type ?? wishFor(res.stats, signature)
    await saveVitals(tx, p.id, res.stats, {
      bond,
      xp,
      stage,
      form: evolutionForm,
      wish: nextWish,
      wishAt: wishGranted ? new Date() : undefined,
    })
    if (stage > p.stage) {
      const title = stage === 4 ? `became ${evolutionForm}` : `reached ${stageNames[stage - 1]}`
      await tx`insert into pet_events (pet_id, title, body) values (${p.id}, ${title}, ${`${p.name ?? 'Your Voltbit'} ${title} after ${xp} XP.`})`
      await tx`insert into diary_entries (pet_id, kind, body) values (${p.id}, 'evolution', ${`The room filled with mint light as ${p.name ?? 'your Voltbit'} ${title}.`})`
    }
    const note = wishGranted ? `${res.note} Wish Spark granted.` : res.note
    const fresh = (await petForUser(userId, tx))!
    return { pet: await viewOf(fresh, tx), emote: res.emote, note, wishGranted }
  })
}

export async function eat(userId: number, meal: { item: string; category: Category; color: string; verdict: 'yum' | 'yuck' }): Promise<{ pet: PetView; meal: Meal }> {
  return sql.begin(async (tx) => {
    const p = await petForUser(userId, tx, true)
    if (!p) throw new PetError(404, 'No pet found')
    if (!p.hatched_at) throw new PetError(409, 'Hatch your Voltbit first')
    const stats = applyMeal(currentStats(p), meal.category, meal.verdict)
    await saveVitals(tx, p.id, stats)
    const [row] = await tx<MealRow[]>`
      insert into meals (pet_id, item, category, color, verdict)
      values (${p.id}, ${meal.item}, ${meal.category}, ${meal.color}, ${meal.verdict})
      returning id, item, category, color, verdict, created_at`
    const fresh = (await petForUser(userId, tx))!
    return { pet: await viewOf(fresh, tx), meal: toMeal(row) }
  })
}

export async function scavenge(userId: number, kind: PickupKind): Promise<PetView> {
  return sql.begin(async (tx) => {
    const p = await petForUser(userId, tx, true)
    if (!p) throw new PetError(404, 'No pet found')
    if (!p.hatched_at) throw new PetError(409, 'Hatch your Voltbit first')
    await saveVitals(tx, p.id, applyPickup(currentStats(p), kind))
    await tx`insert into care_events (pet_id, action) values (${p.id}, 'play')`
    const fresh = (await petForUser(userId, tx))!
    return viewOf(fresh, tx)
  })
}

export async function timeskip(userId: number, hours: number): Promise<PetView> {
  return sql.begin(async (tx) => {
    const p = await petForUser(userId, tx, true)
    if (!p) throw new PetError(404, 'No pet found')
    if (!p.hatched_at) throw new PetError(409, 'Hatch your Voltbit first')
    const stats = currentStats(p, Date.now() + hours * HOUR)
    await saveVitals(tx, p.id, stats)
    const fresh = (await petForUser(userId, tx))!
    return viewOf(fresh, tx)
  })
}

export async function touchVisit(userId: number): Promise<{ pet: PetView; staticcast: string | null }> {
  return sql.begin(async (tx) => {
    const p = await petForUser(userId, tx, true)
    if (!p) throw new PetError(404, 'No pet found')
    const now = Date.now()
    let staticcast: string | null = null
    if (p.hatched_at) {
      const stats = currentStats(p, now)
      await saveVitals(tx, p.id, stats)
      const wishData = await careCounts(p.id, tx)
      const wishSignature = currentSignature(p, stats, wishData.counts, wishData.lastAt, now)
      if (now - p.wish_created_at.getTime() > 12 * HOUR) {
        const next = wishFor(stats, wishSignature, asCanonical(p.wish_type || 'feed'))
        await tx`update pets set wish_type = ${next}, wish_created_at = now(), updated_at = now() where id = ${p.id}`
      }
      const awayMs = now - p.last_seen_at.getTime()
      if (awayMs >= 45 * 60_000) {
        const careData = await careCounts(p.id, tx)
        const signature = currentSignature(p, stats, careData.counts, careData.lastAt, now)
        staticcast = staticcastFor(p.name ?? 'your Voltbit', stats, awayMs, signature)
        const [existing] = await tx<{ id: number }[]>`
          select id from diary_entries where pet_id = ${p.id} and kind = 'staticcast' and created_at > ${p.last_seen_at} limit 1`
        if (!existing) await tx`insert into diary_entries (pet_id, kind, body) values (${p.id}, 'staticcast', ${staticcast})`
      }
      await tx`update pets set last_seen_at = now(), updated_at = now() where id = ${p.id}`
    }
    const fresh = (await petForUser(userId, tx))!
    return { pet: await viewOf(fresh, tx), staticcast }
  })
}

export async function leaderboard(): Promise<LeaderboardRow[]> {
  const pets = await sql<PetRow[]>`select ${PET_COLS} from pets p join users u on u.id = p.user_id where p.hatched_at is not null order by p.last_tick_at desc limit 300`
  if (pets.length === 0) return []
  const ids = pets.map((p) => p.id)
  const meals = await sql<(MealRow & { pet_id: number })[]>`
    select id, pet_id, item, category, color, verdict, created_at from meals
    where pet_id = any(${ids}::int[]) and verdict = 'yum' order by created_at asc, id asc`
  const care = await sql<{ pet_id: number; total: number }[]>`
    select pet_id, count(*)::int as total from care_events where pet_id = any(${ids}::int[]) group by pet_id`
  const careBy = new Map(care.map((c) => [c.pet_id, c.total]))
  const mealsBy = new Map<number, Meal[]>()
  for (const m of meals) {
    const list = mealsBy.get(m.pet_id) ?? []
    list.push(toMeal(m))
    mealsBy.set(m.pet_id, list)
  }
  const now = Date.now()
  return pets
    .map((p) => {
      const stats = currentStats(p, now)
      const parts = partsFrom(mealsBy.get(p.id) ?? [])
      const yum = parts.reduce((n, x) => n + x.count, 0)
      return {
        name: p.name ?? 'Unnamed',
        owner: p.owner,
        stage: stageFor(true, yum, careBy.get(p.id) ?? 0),
        mood: stats.mood,
        archetype: personalityFor(parts, stats, { snack: 0, charge: 0, play: 0, soothe: 0 }).archetype,
        parts,
        happiness: happiness(stats, p.bond),
        careSignature: 'unformed' as const,
        stageName: stageNames[Math.max(1, Math.min(4, p.stage)) - 1],
        lastSeenAt: p.last_seen_at.toISOString(),
        bond: p.bond,
      }
    })
    .sort((a, b) => (b.happiness ?? 0) - (a.happiness ?? 0) || b.bond - a.bond)
    .slice(0, 50)
    .map(({ bond: _bond, ...r }, i) => ({ rank: i + 1, ...r }))
}

export async function logChat(petId: number, role: 'user' | 'pet', text: string) {
  await sql`insert into chat_messages (pet_id, role, text) values (${petId}, ${role}, ${text.slice(0, 1000)})`
}

export async function recentChat(petId: number, limit = 10) {
  const rows = await sql<{ role: 'user' | 'pet'; text: string }[]>`
    select role, text from chat_messages where pet_id = ${petId} order by created_at desc, id desc limit ${limit}`
  return rows.reverse()
}

export async function listDiary(petId: number, limit = 20) {
  const rows = await sql<{ id: number; kind: 'staticcast' | 'night' | 'evolution' | 'welcome'; body: string; created_at: Date }[]>`
    select id, kind, body, created_at from diary_entries where pet_id = ${petId} order by created_at desc, id desc limit ${limit}`
  return rows.map((r) => ({ id: r.id, kind: r.kind, body: r.body, createdAt: r.created_at.toISOString() }))
}

export async function listMemories(petId: number, limit = 20): Promise<MemoryView[]> {
  const rows = await sql<{ id: number; fact: string; created_at: Date }[]>`
    select id, fact, created_at from pet_memories where pet_id = ${petId} order by created_at desc, id desc limit ${limit}`
  return rows.map((r) => ({ id: r.id, fact: r.fact, createdAt: r.created_at.toISOString() }))
}

export async function addMemory(petId: number, fact: string): Promise<MemoryView | null> {
  const normalized = fact.trim().replace(/\s+/g, ' ').slice(0, 220)
  if (normalized.length < 4) return null
  const [dupe] = await sql<{ id: number }[]>`select id from pet_memories where pet_id = ${petId} and lower(fact) = lower(${normalized}) limit 1`
  if (dupe) return null
  const [row] = await sql<{ id: number; fact: string; created_at: Date }[]>`
    insert into pet_memories (pet_id, fact) values (${petId}, ${normalized}) returning id, fact, created_at`
  await sql`delete from pet_memories where pet_id = ${petId} and id not in (select id from pet_memories where pet_id = ${petId} order by created_at desc, id desc limit 20)`
  return { id: row.id, fact: row.fact, createdAt: row.created_at.toISOString() }
}

export async function deleteMemory(petId: number, id: number) {
  const rows = await sql`delete from pet_memories where pet_id = ${petId} and id = ${id} returning id`
  return rows.length > 0
}

export async function dreamAllPets() {
  const pets = await sql<PetRow[]>`select ${PET_COLS} from pets p join users u on u.id = p.user_id where p.hatched_at is not null`
  let written = 0
  for (const pet of pets) {
    await sql.begin(async (tx) => {
      const locked = await petForUser(pet.user_id, tx, true)
      if (!locked) return
      const stats = currentStats(locked)
      await saveVitals(tx, locked.id, stats)
      const careData = await careCounts(locked.id, tx)
      const signature = currentSignature(locked, stats, careData.counts, careData.lastAt)
      const [existing] = await tx<{ id: number }[]>`
        select id from diary_entries where pet_id = ${locked.id} and kind = 'night' and created_at::date = current_date limit 1`
      if (!existing) {
        await tx`insert into diary_entries (pet_id, kind, body) values (${locked.id}, 'night', ${nightTransmissionFor(stats, signature)})`
        written++
      }
    })
  }
  return { pets: pets.length, written }
}
