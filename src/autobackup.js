import { getSetting, setSetting } from './db.js'
import { vaultUnlocked, decryptText } from './vault.js'
import { pushSync } from './sync.js'

export const DAY_MS = 24 * 60 * 60 * 1000
export const RETRY_GAP_MS = 10 * 60 * 1000

export function backupDue(nowMs, lastIso) {
  if (!lastIso) return true
  const t = Date.parse(lastIso)
  if (!isFinite(t)) return true
  return nowMs - t >= DAY_MS - 60000
}

export function backupStatus(nowMs = Date.now()) {
  const token = getSetting('sync.token')
  const pass = getSetting('sync.pass')
  const last = getSetting('sync.lastBackup')
  const err = getSetting('sync.lastError')
  const tried = getSetting('sync.lastTry')
  if (!token || !pass) return { state: 'no_token', last, error: '', lastTry: tried }
  if (err) return { state: 'error', last, error: err, lastTry: tried }
  if (!last) return { state: 'never', last: '', error: '', lastTry: tried }
  return { state: backupDue(nowMs, last) ? 'due' : 'ok', last, error: '', lastTry: tried }
}

export async function maybeAutoBackup({ force = false, nowMs = Date.now() } = {}) {
  const tokenEnc = getSetting('sync.token')
  const passEnc = getSetting('sync.pass')
  if (!tokenEnc || !passEnc) return { ok: false, reason: 'no_token' }
  if (!vaultUnlocked()) return { ok: false, reason: 'locked' }
  const last = getSetting('sync.lastBackup')
  if (!force && !backupDue(nowMs, last)) return { ok: false, reason: 'not_due' }
  const tried = getSetting('sync.lastTry')
  const triedMs = tried ? Date.parse(tried) : 0
  if (!force && isFinite(triedMs) && triedMs && nowMs - triedMs < RETRY_GAP_MS) return { ok: false, reason: 'cooldown' }
  setSetting('sync.lastTry', new Date(nowMs).toISOString())
  try {
    const token = (await decryptText(tokenEnc)).trim()
    const pass = await decryptText(passEnc)
    const r = await pushSync({ token, gistId: getSetting('sync.gist'), passphrase: pass })
    setSetting('sync.gist', r.id)
    setSetting('sync.lastBackup', new Date(nowMs).toISOString())
    setSetting('sync.lastError', '')
    return { ok: true, id: r.id, size: r.size }
  } catch (e) {
    setSetting('sync.lastError', e.message || String(e))
    return { ok: false, reason: 'error', error: e.message || String(e) }
  }
}
