// Runs the real app in-process against the real database in DATABASE_URL. Skipped when it isn't set.
import { afterAll, describe, expect, it } from 'vitest'

const hasDb = !!process.env.DATABASE_URL

describe.skipIf(!hasDb)('API against the real database', async () => {
  if (!hasDb) return
  const { buildApp } = await import('./app.ts')
  const { migrate } = await import('./db/schema.ts')
  const { sql } = await import('./db/client.ts')
  await migrate()
  const app = buildApp()
  const username = `t_${Date.now().toString(36)}`
  let cookie = ''

  const call = async (method: string, path: string, body?: unknown) => {
    const res = await app.request(path, {
      method,
      headers: { 'content-type': 'application/json', cookie, 'x-forwarded-for': `10.0.0.${Math.floor(Math.random() * 250)}` },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    })
    const set = res.headers.get('set-cookie')
    if (set) cookie = set.split(';')[0]
    return { status: res.status, json: (await res.json()) as any }
  }

  afterAll(async () => {
    await sql`delete from users where username = ${username}`
    await sql.end()
  })

  it('rejects bad sign-ups and protected calls without a session', async () => {
    expect((await call('GET', '/api/pet')).status).toBe(401)
    expect((await call('POST', '/api/auth/signup', { username: 'A', password: 'x' })).status).toBe(400)
    expect((await call('POST', '/api/auth/signup', 'not json')).status).toBe(400)
  })

  it('signs up, hatches, cares, fast-forwards and logs out', async () => {
    const signup = await call('POST', '/api/auth/signup', { username: username.toUpperCase(), password: 'secret12' })
    expect(signup).toMatchObject({ status: 200, json: { user: { username } } })
    expect((await call('POST', '/api/auth/signup', { username, password: 'secret12' })).status).toBe(409)

    const egg = await call('GET', '/api/pet')
    expect(egg.json.pet.stage).toBe('egg')
    expect((await call('POST', '/api/pet/care', { action: 'snack' })).status).toBe(409)
    expect((await call('POST', '/api/pet/hatch', { name: '   ' })).status).toBe(400)

    const hatched = await call('POST', '/api/pet/hatch', { name: 'Bolt' })
    expect(hatched.json).toMatchObject({ emote: 'hatch', pet: { name: 'Bolt', stage: 'bitling' } })
    expect((await call('POST', '/api/pet/hatch', { name: 'Again' })).status).toBe(409)

    const charged = await call('POST', '/api/pet/care', { action: 'charge' })
    expect(charged.json.emote).toBe('charge')
    expect(charged.json.pet.stats.battery).toBe(100)
    expect((await call('POST', '/api/pet/care', { action: 'dance' })).status).toBe(400)
    expect([200, 429]).toContain((await call('POST', '/api/pet/care', { action: 'soothe' })).status)

    expect((await call('POST', '/api/pet/timeskip', { hours: 0 })).status).toBe(400)
    const later = await call('POST', '/api/pet/timeskip', { hours: 10 })
    expect(later.json.pet.stats.belly).toBeGreaterThan(50)
    expect(later.json.pet.stats.belly).toBeLessThan(60)

    // State is restored from the database on the next read.
    const again = await call('GET', '/api/pet')
    expect(again.json.pet.stats.belly).toBeLessThan(60)

    const board = await call('GET', '/api/leaderboard')
    expect(Array.isArray(board.json.rows)).toBe(true)

    await call('POST', '/api/auth/logout')
    expect((await call('GET', '/api/me')).status).toBe(401)
    expect((await call('POST', '/api/auth/login', { username, password: 'wrongpass' })).status).toBe(401)
    expect((await call('POST', '/api/auth/login', { username, password: 'secret12' })).status).toBe(200)
  }, 60_000)
})
