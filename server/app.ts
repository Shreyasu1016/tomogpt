import { Hono } from 'hono'
import { serveStatic } from '@hono/node-server/serve-static'
import { getConnInfo } from '@hono/node-server/conninfo'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { CareAction, PickupKind } from '../shared/types.ts'
import { checkCredentials, checkSignup, createEmailUser, createUser, endSession, rateLimit, requireUser, startSession, verifyUser, type AuthEnv } from './auth.ts'
import {
  addMemory,
  care,
  deleteMemory,
  dreamAllPets,
  hatch,
  leaderboard,
  listDiary,
  listMemories,
  petForUser,
  PetError,
  scavenge,
  timeskip,
  touchVisit,
  viewOf,
} from './pet/store.ts'
import { chatCountToday, chatWithPet, safeErr } from './ai/chat.ts'
import { issueTicket } from './ai/live.ts'

const CARE: CareAction[] = ['snack', 'charge', 'play', 'soothe']
const PICKUPS: PickupKind[] = ['bolt', 'cell', 'gear']
export const DEMO_LOGIN = { email: 'demo@tomo.app', password: 'TomoDemo123!' }

async function body(c: { req: { json: () => Promise<unknown> } }): Promise<Record<string, unknown> | null> {
  try {
    const b = await c.req.json()
    return b && typeof b === 'object' ? (b as Record<string, unknown>) : null
  } catch {
    return null
  }
}

function ip(c: Parameters<typeof getConnInfo>[0]): string {
  const fwd = c.req.header('x-forwarded-for')
  if (fwd) return fwd.split(',')[0].trim()
  try {
    return getConnInfo(c).remote.address ?? 'unknown'
  } catch {
    return 'unknown'
  }
}

export function buildApp() {
  const app = new Hono<AuthEnv>()

  app.onError((err, c) => {
    if (err instanceof PetError) return c.json({ error: err.message }, err.status)
    console.error('[api]', c.req.method, c.req.path, safeErr(err))
    return c.json({ error: 'Something went wrong on our side. Try again.' }, 500)
  })

  app.get('/api/health', (c) => c.json({ ok: true, product: 'TOMO' }))

  app.post('/api/auth/signup', async (c) => {
    if (!rateLimit('auth:' + ip(c), 20, 60_000)) return c.json({ error: 'Too many tries. Wait a minute.' }, 429)
    const creds = checkSignup(await body(c))
    if (typeof creds === 'string') return c.json({ error: creds }, 400)
    const user = creds.email ? await createEmailUser(creds.email, creds.name!, creds.password) : await createUser(creds.username!, creds.password)
    if (!user) return c.json({ error: creds.email ? 'That email already has an account.' : 'That username is taken.' }, 409)
    await startSession(c, user.id)
    return c.json({ user: { username: user.username } })
  })

  app.post('/api/auth/login', async (c) => {
    if (!rateLimit('auth:' + ip(c), 20, 60_000)) return c.json({ error: 'Too many tries. Wait a minute.' }, 429)
    const creds = checkCredentials(await body(c))
    if (typeof creds === 'string') return c.json({ error: 'Wrong username/email or password.' }, 401)
    const user = await verifyUser(creds.username, creds.password)
    if (!user) return c.json({ error: 'Wrong username/email or password.' }, 401)
    await startSession(c, user.id)
    return c.json({ user: { username: user.username } })
  })

  app.post('/api/auth/demo', async (c) => {
    if (!rateLimit('demo:' + ip(c), 12, 60_000)) return c.json({ error: 'Too many demo tries. Wait a minute.' }, 429)
    const user = await verifyUser(DEMO_LOGIN.email, DEMO_LOGIN.password)
    if (!user) return c.json({ error: 'Demo account is not seeded yet. Run npm run seed.' }, 503)
    await startSession(c, user.id)
    return c.json({ user: { username: user.username } })
  })

  app.post('/api/auth/logout', async (c) => {
    await endSession(c)
    return c.json({ ok: true })
  })

  app.get('/api/leaderboard', async (c) => {
    const rows = await leaderboard()
    const averageMood = rows.length ? rows.reduce((n, r) => n + r.mood, 0) / rows.length : 0
    const weather = !rows.length ? 'clear' : averageMood >= 75 ? 'clear' : averageMood >= 55 ? 'drifting' : averageMood >= 35 ? 'static' : 'storm'
    return c.json({ rows, sky: { weather, averageMood: Math.round(averageMood) } })
  })

  app.get('/api/cron/dream', async (c) => {
    const secret = process.env.CRON_SECRET
    if (!secret) return c.json({ error: 'CRON_SECRET is not configured.' }, 503)
    if (c.req.header('authorization') !== `Bearer ${secret}`) return c.json({ error: 'Unauthorized.' }, 401)
    return c.json(await dreamAllPets())
  })

  app.use('/api/me', requireUser)
  app.use('/api/pet', requireUser)
  app.use('/api/pet/*', requireUser)
  app.use('/api/chat', requireUser)
  app.use('/api/diary', requireUser)
  app.use('/api/memories', requireUser)
  app.use('/api/memories/*', requireUser)
  app.use('/api/live/ticket', requireUser)

  app.post('/api/live/ticket', (c) => c.json({ ticket: issueTicket(c.get('user')) }))

  app.get('/api/me', (c) => c.json({ user: { username: c.get('user').username } }))

  app.get('/api/pet', async (c) => {
    const result = await touchVisit(c.get('user').id)
    const [diary, memories] = await Promise.all([listDiary(result.pet.id, 12), listMemories(result.pet.id, 5)])
    return c.json({ ...result, diary, memories, serverTime: new Date().toISOString() })
  })

  app.post('/api/pet/hatch', async (c) => {
    const b = await body(c)
    const name = typeof b?.name === 'string' ? b.name.replace(/\s+/g, ' ').trim() : ''
    const color = typeof b?.color === 'string' && /^[a-z0-9_-]{1,24}$/i.test(b.color) ? b.color : 'mint'
    if (name.length < 2 || name.length > 24) return c.json({ error: 'Give your Voltbit a name of 2 to 24 characters.' }, 400)
    return c.json({ pet: await hatch(c.get('user').id, name, color), emote: 'hatch' })
  })

  app.post('/api/pet/care', async (c) => {
    const user = c.get('user')
    const b = await body(c)
    const action = b?.action as CareAction
    if (!CARE.includes(action)) return c.json({ error: 'Action must be snack, charge, play or soothe.' }, 400)
    if (!rateLimit('care:' + user.id, 1, 1500)) return c.json({ error: 'Give the little signal a second to settle.' }, 429)
    return c.json(await care(user.id, action))
  })

  app.post('/api/pet/scavenge', async (c) => {
    const user = c.get('user')
    const b = await body(c)
    const kind = b?.kind as PickupKind
    if (!PICKUPS.includes(kind)) return c.json({ error: 'Kind must be bolt, cell or gear.' }, 400)
    if (!rateLimit('scav:' + user.id, 1, 1500) || !rateLimit('scavh:' + user.id, 60, 3_600_000)) return c.json({ error: 'Slow down.' }, 429)
    return c.json({ pet: await scavenge(user.id, kind) })
  })

  app.post('/api/pet/timeskip', async (c) => {
    const b = await body(c)
    const hours = Number(b?.hours)
    if (!Number.isFinite(hours) || hours < 1 || hours > 24) return c.json({ error: 'Hours must be 1 to 24.' }, 400)
    return c.json({ pet: await timeskip(c.get('user').id, hours) })
  })

  app.get('/api/diary', async (c) => {
    const p = await petForUser(c.get('user').id)
    if (!p) return c.json({ error: 'No pet found.' }, 404)
    return c.json({ entries: await listDiary(p.id, 50) })
  })

  app.get('/api/memories', async (c) => {
    const p = await petForUser(c.get('user').id)
    if (!p) return c.json({ error: 'No pet found.' }, 404)
    return c.json({ memories: await listMemories(p.id, 20) })
  })

  app.post('/api/memories', async (c) => {
    const b = await body(c)
    const fact = typeof b?.fact === 'string' ? b.fact.trim() : ''
    if (fact.length < 4 || fact.length > 220) return c.json({ error: 'Memory must be 4 to 220 characters.' }, 400)
    const p = await petForUser(c.get('user').id)
    if (!p) return c.json({ error: 'No pet found.' }, 404)
    const memory = await addMemory(p.id, fact)
    return c.json({ memory, memories: await listMemories(p.id, 20) }, memory ? 201 : 200)
  })

  app.delete('/api/memories/:id', async (c) => {
    const id = Number(c.req.param('id'))
    if (!Number.isInteger(id) || id < 1) return c.json({ error: 'Bad memory id.' }, 400)
    const p = await petForUser(c.get('user').id)
    if (!p) return c.json({ error: 'No pet found.' }, 404)
    if (!(await deleteMemory(p.id, id))) return c.json({ error: 'Memory not found.' }, 404)
    return c.json({ ok: true })
  })

  app.post('/api/chat', async (c) => {
    const user = c.get('user')
    if (!rateLimit('chat:' + user.id, 15, 60_000)) return c.json({ error: 'Slow down; the little receiver is still warm.' }, 429)
    const b = await body(c)
    const message = typeof b?.message === 'string' ? b.message.trim() : ''
    if (message.length < 1 || message.length > 500) return c.json({ error: 'Message must be 1 to 500 characters.' }, 400)
    const p = await petForUser(user.id)
    if (!p) return c.json({ error: 'No pet found.' }, 404)
    if (!p.hatched_at) return c.json({ error: 'Hatch your Voltbit first.' }, 409)
    if ((await chatCountToday(p.id)) >= 20) return c.json({ error: 'That is enough chatting for today. The radio room needs quiet.' }, 429)
    const result = await chatWithPet(p, message)
    const fresh = await petForUser(user.id)
    return c.json({ ...result, pet: await viewOf(fresh!), memories: await listMemories(p.id, 5) })
  })

  app.all('/api/*', (c) => c.json({ error: 'Not found' }, 404))

  // Built front end (production). In dev, Vite serves the front end.
  const dist = fileURLToPath(new URL('../web/dist', import.meta.url))
  if (existsSync(dist)) {
    const index = readFileSync(`${dist}/index.html`, 'utf8')
    app.use('/assets/*', async (c, next) => {
      await next()
      c.header('Cache-Control', 'public, max-age=31536000, immutable')
    })
    app.use('/*', serveStatic({ root: dist }))
    app.get('*', (c) => c.html(index))
  }

  return app
}
