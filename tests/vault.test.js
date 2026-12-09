import { describe, it, expect, beforeEach } from 'vitest'
import { createVault, unlockVault, encryptText, decryptText, lockVault, removeVault, isEncrypted } from '../src/vault.js'

describe('encrypted vault', () => {
  beforeEach(() => { try { removeVault() } catch (e) {} lockVault(); localStorage.clear() })

  it('round-trips a secret through AES-GCM', async () => {
    await createVault('passphrase-123')
    const enc = await encryptText('sk-secret-key-value')
    expect(isEncrypted(enc)).toBe(true)
    expect(enc).not.toContain('sk-secret')
    expect(await decryptText(enc)).toBe('sk-secret-key-value')
  })

  it('refuses the wrong passphrase and stays locked', async () => {
    await createVault('passphrase-123')
    const enc = await encryptText('hello')
    lockVault()
    expect(await unlockVault('wrong-pass')).toBe(false)
    await unlockVault('passphrase-123')
    expect(await decryptText(enc)).toBe('hello')
  })

  it('rejects a short passphrase', async () => {
    await expect(createVault('123')).rejects.toThrow()
  })
})
