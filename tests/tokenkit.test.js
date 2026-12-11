import { describe, it, expect } from 'vitest'
import { b64urlEncode, b64urlDecode, b64Encode, b64Decode, decodeJwt, jwtState, humanDuration, hashText, hmacSign, sameDigest, normalizeHash, hashLooksLike } from '../src/tokenkit.js'

const makeJwt = (header, payload, sig = 'sig') =>
  b64urlEncode(JSON.stringify(header)) + '.' + b64urlEncode(JSON.stringify(payload)) + '.' + sig

describe('token toolkit', () => {
  it('round-trips base64url including Arabic', () => {
    const text = 'مرحبا بالعالم ✓'
    expect(b64urlDecode(b64urlEncode(text))).toBe(text)
    expect(b64Encode(b64Decode(b64Encode('abc')))).toBe(b64Encode('abc'))
  })

  it('decodes a JWT header and payload', () => {
    const token = makeJwt({ alg: 'HS256', typ: 'JWT' }, { sub: '42', name: 'محمود', exp: 1900000000 })
    const res = decodeJwt(token)
    expect(res.ok).toBe(true)
    expect(res.header.alg).toBe('HS256')
    expect(res.payload.name).toBe('محمود')
    expect(res.signature).toBe('sig')
  })

  it('reports a token that is not a JWT', () => {
    expect(decodeJwt('abc').ok).toBe(false)
    expect(decodeJwt('a.b').ok).toBe(false)
  })

  it('reads expiry and issue time', () => {
    const now = 1_800_000_000_000
    const live = jwtState({ exp: 1_800_000_600, iat: 1_799_999_400, nbf: 1_799_999_400 }, now)
    expect(live.expired).toBe(false)
    expect(live.notYet).toBe(false)
    expect(live.expiresInSeconds).toBe(600)
    expect(jwtState({ exp: 1_799_999_000 }, now).expired).toBe(true)
    expect(jwtState({ nbf: 1_800_009_000 }, now).notYet).toBe(true)
    expect(jwtState({}, now).exp).toBe(null)
  })

  it('formats durations for humans', () => {
    expect(humanDuration(600)).toContain('دقيقة')
    expect(humanDuration(7200)).toContain('ساعة')
    expect(humanDuration(90000)).toContain('يوم')
  })

  it('hashes and signs with the browser crypto', async () => {
    expect(await hashText('abc', 'SHA-256')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
    const sig = await hmacSign('key', 'The quick brown fox jumps over the lazy dog')
    expect(sig).toBe('f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8')
  })

  it('compares digests without caring about case or spaces', () => {
    expect(sameDigest('ABCD', 'abcd')).toBe(true)
    expect(sameDigest('abcd', 'abce')).toBe(false)
    expect(sameDigest('abcd', 'abc')).toBe(false)
    expect(normalizeHash('AB:CD EF')).toBe('abcdef')
  })

  it('names the hash from its length', () => {
    expect(hashLooksLike('a'.repeat(64))).toBe('SHA-256')
    expect(hashLooksLike('a'.repeat(32))).toBe('MD5')
    expect(hashLooksLike('zzz')).toBe('unknown')
  })
})
