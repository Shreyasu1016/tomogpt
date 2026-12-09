import { sql } from './client.ts'
import { createUser } from '../auth.ts'

export const DEMO = { username: 'demo', password: 'kabaadi123' }

/** Creates the judges' demo account with a hatched bot that has already eaten a few things. Safe to run on every boot. */
export async function seedDemo() {
  const user = await createUser(DEMO.username, DEMO.password)
  if (!user) return // already exists
  const [pet] = await sql<{ id: number }[]>`
    update pets set name = 'Jugaad', hatched_at = now() - interval '26 hours', stats_at = now(),
      belly = 46, battery = 58, mood = 72
    where user_id = ${user.id} returning id`
  const meals = [
    ['steel spoon', 'metal', '#b8bcc2', 'yum', 30],
    ['Parle-G biscuit', 'food', '#e3b25a', 'yum', 28],
    ['old earphones', 'electronics', '#f2f2f2', 'yum', 20],
    ['lemon', 'food', '#e8d33a', 'yuck', 12],
    ['bike key', 'metal', '#c9a94a', 'yum', 6],
  ] as const
  for (const [item, category, color, verdict, hoursAgo] of meals) {
    await sql`insert into meals (pet_id, item, category, color, verdict, created_at)
      values (${pet.id}, ${item}, ${category}, ${color}, ${verdict}, now() - ${hoursAgo + ' hours'}::interval)`
  }
  for (const [action, hoursAgo] of [['charge', 20], ['play', 8], ['snack', 3]] as const) {
    await sql`insert into care_events (pet_id, action, created_at) values (${pet.id}, ${action}, now() - ${hoursAgo + ' hours'}::interval)`
  }
  console.log('[seed] demo account created')
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await import('./schema.ts').then((m) => m.migrate())
  await seedDemo()
  await sql.end()
}
