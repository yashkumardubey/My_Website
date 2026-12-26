import { describe, expect, it } from 'vitest'
import { createOwnerSecurity, ownerPortalDisabled, sourceFingerprint } from './owner-security.js'

const secret = Buffer.alloc(32, 9)
const a = 'ab' + '1'.repeat(62)
const b = 'ab' + '2'.repeat(62)
function fixture() {
  let now = 1_000_000
  const data = new Map()
  const mutate = async (slot, update) => {
    const { next, result } = update(data.get(slot) ?? null)
    if (next !== null) data.set(slot, structuredClone(next))
    return result
  }
  return { data, clock: () => now, mutate, advance(ms) { now += ms } }
}

describe('owner portal intrusion controls', () => {
  it('blocks repeated rejected keys, keeps the owner and other sources usable, and expires the block', async () => {
    const f = fixture()
    const x = createOwnerSecurity(f)
    const y = createOwnerSecurity(f)
    for (let i = 0; i < 4; i++) expect(await x.attempt('invalid', a)).toMatchObject({ blocked: false, alert: false })
    expect(await y.attempt('invalid', a)).toMatchObject({ blocked: true, alert: true, retryAfter: 900 })
    expect(await x.attempt('invalid', a)).toMatchObject({ blocked: true, alert: false })
    expect(await y.attempt('authorized', a)).toMatchObject({ allowed: true })
    expect(await y.attempt('invalid', b)).toMatchObject({ blocked: false })
    f.advance(900_001)
    expect(await x.attempt('invalid', a)).toMatchObject({ blocked: false, alert: false })
  })
  it('bounds authorized traffic and allows recovery without clearing OTP state', async () => {
    const f = fixture()
    const x = createOwnerSecurity(f)
    for (let i = 0; i < 30; i++) expect((await x.attempt('authorized', a)).allowed).toBe(true)
    expect(await x.attempt('authorized', a)).toMatchObject({ allowed: false, blocked: true, retryAfter: 60 })
    f.advance(60_001)
    expect((await x.attempt('authorized', a)).allowed).toBe(true)
  })
  it('uses a fixed shard set and refuses overflow instead of evicting an active block', async () => {
    const f = fixture()
    const x = createOwnerSecurity(f)
    for (let n = 0; n < 16; n++) await x.attempt('invalid', 'ab' + n.toString(16).padStart(62, '0'))
    expect(await x.attempt('invalid', a)).toMatchObject({ allowed: false, blocked: true })
    expect(f.data.size).toBe(1)
    expect(f.data.get('invalid/ab').entries).toHaveLength(16)
  })
  it('reserves at most one alert per hour globally, including across instances', async () => {
    const f = fixture()
    const x = createOwnerSecurity(f)
    const y = createOwnerSecurity(f)
    expect(await x.claimAlert()).toBe(true)
    expect(await y.claimAlert()).toBe(false)
    f.advance(3_600_001)
    expect(await y.claimAlert()).toBe(true)
  })
  it('uses trusted platform source or direct connection, aggregates IPv6, and ignores spoofed forwarding headers', () => {
    const source = (headers, remoteAddress, env) => sourceFingerprint({ headers, socket: { remoteAddress } }, secret, env)
    expect(source({ 'x-vercel-forwarded-for': '2001:db8::1' }, null, { VERCEL: '1' }))
      .toBe(source({ 'x-vercel-forwarded-for': '2001:db8::ab' }, null, { VERCEL: '1' }))
    expect(source({ 'x-forwarded-for': '203.0.113.1' }, '192.0.2.1', {}))
      .toBe(source({ 'x-forwarded-for': '203.0.113.8', 'x-vercel-forwarded-for': '203.0.113.4' }, '192.0.2.1', {}))
    expect(source({}, '::ffff:192.0.2.1', {})).toBe(source({}, '192.0.2.1', {}))
    expect(source({ 'x-vercel-forwarded-for': '192.0.2.1, 203.0.113.1' }, '192.0.2.1', { VERCEL: '1' }))
      .toBe(source({}, '192.0.2.8', { VERCEL: '1' }))
    expect(source({}, '192.0.2.1', {})).toMatch(/^[a-f0-9]{64}$/)
  })
  it('rejects corrupt state and unexpected identities', async () => {
    const f = fixture()
    const x = createOwnerSecurity(f)
    f.data.set('invalid/ab', { version: 1, entries: [{ key: a, count: 999 }] })
    await expect(x.attempt('invalid', a)).rejects.toThrow()
    await expect(x.attempt('invalid', '../secret')).rejects.toThrow()
  })
  it('switches off the entire private portal and fails closed on malformed flags', () => {
    expect(ownerPortalDisabled({})).toBe(false)
    expect(ownerPortalDisabled({ OWNER_PORTAL_DISABLED: 'false' })).toBe(false)
    for (const value of ['true', '1', 'typo', '']) expect(ownerPortalDisabled({ OWNER_PORTAL_DISABLED: value })).toBe(true)
  })
})
