import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { initDB, run, getSetting, setSetting } from '../src/db.js'
import { createVault, lockVault, encryptText, removeVault } from '../src/vault.js'
import { backupDue, backupStatus, maybeAutoBackup, DAY_MS, RETRY_GAP_MS } from '../src/autobackup.js'

beforeAll(async () => {
  globalThis.__SQL_WASM__ = fs.readFileSync(path.resolve('node_modules/sql.js/dist/sql-wasm.wasm'))
  await initDB()
})

const NOW = Date.parse('2026-12-09T20:00:00.000Z')

beforeEach(() => {
  ;['sync.token', 'sync.pass', 'sync.gist', 'sync.lastBackup', 'sync.lastError', 'sync.lastTry'].forEach((k) => setSetting(k, ''))
  vi.restoreAllMocks()
  try { removeVault() } catch (e) {}
  lockVault()
  localStorage.clear()
})

describe('automatic daily encrypted backup', () => {
  it('is due once a day', () => {
    expect(backupDue(NOW, '')).toBe(true)
    expect(backupDue(NOW, 'not-a-date')).toBe(true)
    expect(backupDue(NOW, new Date(NOW - 60 * 60 * 1000).toISOString())).toBe(false)
    expect(backupDue(NOW, new Date(NOW - (DAY_MS - 5 * 60 * 1000)).toISOString())).toBe(false)
    expect(backupDue(NOW, new Date(NOW - (DAY_MS + 60 * 1000)).toISOString())).toBe(true)
  })

  it('degrades cleanly when no token is configured', async () => {
    const r = await maybeAutoBackup({ nowMs: NOW })
    expect(r).toEqual({ ok: false, reason: 'no_token' })
    expect(backupStatus().state).toBe('no_token')
    expect(getSetting('sync.lastTry')).toBe('')
  })

  it('does nothing while the vault is locked', async () => {
    setSetting('sync.token', 'enc-token')
    setSetting('sync.pass', 'enc-pass')
    const r = await maybeAutoBackup({ nowMs: NOW })
    expect(r.reason).toBe('locked')
    expect(getSetting('sync.lastBackup')).toBe('')
  })

  it('uploads once, records the time, then stays quiet until tomorrow', async () => {
    await createVault('vaultpass1')
    setSetting('sync.token', await encryptText('ghp_stub'))
    setSetting('sync.pass', await encryptText('backup-pass-9'))
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: 'gist42', html_url: 'https://gist.github.com/x/gist42' }), { status: 200 }))
    globalThis.fetch = fetchMock

    const first = await maybeAutoBackup({ nowMs: NOW })
    expect(first.ok).toBe(true)
    expect(first.id).toBe('gist42')
    expect(getSetting('sync.gist')).toBe('gist42')
    expect(Date.parse(getSetting('sync.lastBackup'))).toBe(NOW)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(backupStatus(NOW).state).toBe('ok')

    const second = await maybeAutoBackup({ nowMs: NOW + 60 * 1000 })
    expect(second.reason).toBe('not_due')
    expect(fetchMock).toHaveBeenCalledTimes(1)

    const tomorrow = await maybeAutoBackup({ nowMs: NOW + DAY_MS + 60 * 1000 })
    expect(tomorrow.ok).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('records a failure and never retries in a tight loop', async () => {
    await createVault('vaultpass1')
    setSetting('sync.token', await encryptText('ghp_stub'))
    setSetting('sync.pass', await encryptText('backup-pass-9'))
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ message: 'Bad credentials' }), { status: 401 }))
    globalThis.fetch = fetchMock

    const failed = await maybeAutoBackup({ nowMs: NOW })
    expect(failed.ok).toBe(false)
    expect(failed.reason).toBe('error')
    expect(backupStatus().state).toBe('error')
    expect(getSetting('sync.lastError')).toContain('401')

    const retrySoon = await maybeAutoBackup({ nowMs: NOW + 60 * 1000 })
    expect(retrySoon.reason).toBe('cooldown')
    expect(fetchMock).toHaveBeenCalledTimes(1)

    const retryLater = await maybeAutoBackup({ nowMs: NOW + RETRY_GAP_MS + 60 * 1000 })
    expect(retryLater.reason).toBe('error')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
