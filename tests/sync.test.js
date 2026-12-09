import { describe, it, expect } from 'vitest'
import { encryptBytes, decryptPayload } from '../src/sync.js'

const bytes = new TextEncoder().encode('sqlite-bytes-'.repeat(200))

describe('encrypted sync payload', () => {
  it('encrypts and decrypts the same bytes', async () => {
    const box = await encryptBytes(bytes, 'backup-pass-9')
    const parsed = JSON.parse(box)
    expect(parsed.v).toBe(1)
    expect(parsed.alg).toContain('AES-GCM')
    expect(box).not.toContain('sqlite-bytes')
    const out = await decryptPayload(box, 'backup-pass-9')
    expect(Buffer.from(out).toString()).toBe(Buffer.from(bytes).toString())
  })

  it('rejects a wrong passphrase', async () => {
    const box = await encryptBytes(bytes, 'backup-pass-9')
    await expect(decryptPayload(box, 'nope-nope')).rejects.toThrow()
  })

  it('rejects tampered ciphertext', async () => {
    const box = await encryptBytes(bytes, 'backup-pass-9')
    const parsed = JSON.parse(box)
    const data = Buffer.from(parsed.data, 'base64')
    data[10] = data[10] ^ 0xff
    parsed.data = data.toString('base64')
    await expect(decryptPayload(JSON.stringify(parsed), 'backup-pass-9')).rejects.toThrow()
  })

  it('rejects garbage', async () => {
    await expect(decryptPayload('not json', 'x')).rejects.toThrow()
  })
})
