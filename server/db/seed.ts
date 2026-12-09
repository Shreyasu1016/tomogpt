import bcrypt from 'bcryptjs'
import { sql } from './client.ts'

export const DEMO = { email: 'demo@tomo.app', username: 'demo', password: 'TomoDemo123!' }

async function ensureUser(username: string, password: string, email?: string, displayName?: string) {
  const hash = await bcrypt.hash(password, 10)
  await sql`
    insert into users (username, password_hash, email, display_name)
    values (${username}, ${hash}, ${email ?? null}, ${displayName ?? username})
    on conflict (username) do update set
      email = coalesce(excluded.email, users.email),
      display_name = coalesce(excluded.display_name, users.display_name),
      password_hash = case when users.username = 'demo' then excluded.password_hash else users.password_hash end`
  const [user] = await sql<{ id: number }[]>`select id from users where username = ${username}`
  await sql`insert into pets (user_id) values (${user.id}) on conflict (user_id) do nothing`
  return user.id
}

async function seedPet(userId: number, args: {
  name: string
  fullness: number
  energy: number
  mood: number
  bond: number
  xp: number
  stage: number
  form?: string | null
  wish?: string
  hoursAgoSeen: number
  color?: string
}) {
  const [pet] = await sql<{ id: number }[]>`
    update pets set
      name = ${args.name}, species = 'Voltbit', color = ${args.color ?? 'mint'}, hatched_at = now() - interval '4 days',
      fullness = ${args.fullness}, energy = ${args.energy}, mood = ${args.mood},
      belly = ${args.fullness}, battery = ${args.energy}, bond = ${args.bond}, xp = ${args.xp}, stage = ${args.stage},
      evolution_form = ${args.form ?? null}, wish_type = ${args.wish ?? 'feed'}, wish_created_at = now(),
      stats_at = now(), last_tick_at = now(), last_seen_at = now() - ${args.hoursAgoSeen + ' hours'}::interval,
      updated_at = now()
    where user_id = ${userId} returning id`
  return pet.id
}

async function seedCare(petId: number, rows: readonly (readonly [string, number])[]) {
  const [existing] = await sql<{ n: number }[]>`select count(*)::int as n from care_events where pet_id = ${petId}`
  if (existing.n > 0) return
  for (const [action, hoursAgo] of rows) {
    await sql`insert into care_events (pet_id, action, created_at) values (${petId}, ${action}, now() - ${hoursAgo + ' hours'}::interval)`
  }
}

/** Idempotent TOMO seed: judges' exact demo login plus a varied public Listening Sky. */
export async function seedDemo() {
  const demoId = await ensureUser(DEMO.username, DEMO.password, DEMO.email, 'Demo Keeper')
  const petId = await seedPet(demoId, {
    name: 'Mote',
    fullness: 82,
    energy: 76,
    mood: 84,
    bond: 58,
    xp: 430,
    stage: 3,
    wish: 'soothe',
    hoursAgoSeen: 5,
    color: 'mint',
  })
  await seedCare(petId, [
    ['charge', 65],
    ['feed', 48],
    ['play', 25],
    ['soothe', 12],
    ['feed', 4],
  ])
  const [cast] = await sql<{ id: number }[]>`select id from diary_entries where pet_id = ${petId} and kind = 'staticcast' limit 1`
  if (!cast) {
    await sql`insert into diary_entries (pet_id, kind, body, created_at) values
      (${petId}, 'staticcast', 'I kept the dial turned toward the door for five hours. The room stayed mostly warm, though my antennae drooped at the quietest part. I saved one steady beep for your return.', now() - interval '4 hours')`
  }
  const [welcome] = await sql<{ id: number }[]>`select id from diary_entries where pet_id = ${petId} and kind = 'welcome' limit 1`
  if (!welcome) await sql`insert into diary_entries (pet_id, kind, body) values (${petId}, 'welcome', 'Mote woke beneath the radio dial and chose the mint light as its first favorite frequency.')`

  const sky = [
    ['sky_warm', 'Brindle', 88, 72, 91, 72, 720, 4, 'emberlight', ['feed', 9], ['feed', 4], ['soothe', 2]] as const,
    ['sky_storm', 'Zipstatic', 64, 68, 93, 55, 705, 4, 'arcflash', ['play', 8], ['play', 3], ['feed', 1]] as const,
    ['sky_hush', 'Lowlamp', 76, 83, 79, 80, 710, 4, 'hushglow', ['soothe', 8], ['charge', 5], ['soothe', 1]] as const,
    ['sky_even', 'Tuner', 81, 80, 77, 62, 430, 3, null, ['charge', 20], ['play', 8], ['feed', 3]] as const,
    ['sky_young', 'Niblet', 69, 74, 71, 31, 150, 2, null, ['feed', 9], ['play', 4], ['charge', 1]] as const,
    ['sky_drift', 'Faintpeep', 31, 42, 28, 22, 80, 1, null, ['feed', 80], ['play', 70], ['charge', 55]] as const,
  ]
  for (const [username, name, fullness, energy, mood, bond, xp, stage, form, ...careRows] of sky) {
    const userId = await ensureUser(username, 'TomoDemo123!', `${username}@tomo.app`, username.replace('sky_', 'Sky '))
    const id = await seedPet(userId, { name, fullness, energy, mood, bond, xp, stage, form, wish: 'feed', hoursAgoSeen: 2 })
    await seedCare(id, careRows as readonly (readonly [string, number])[])
  }
  console.log('[seed] TOMO demo and leaderboard seed complete')
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await import('./schema.ts').then((m) => m.migrate())
  await seedDemo()
  await sql.end()
}
