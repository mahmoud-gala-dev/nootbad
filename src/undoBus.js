// One delete pattern for the whole app: remove the row, offer the same toast
// everywhere, put the exact row back if the user taps undo.
import { run } from './db.js'
import { deletePlan } from './undo.js'

let listener = null

export function subscribeUndo(fn) {
  listener = fn
  return () => { if (listener === fn) listener = null }
}

export function deleteRow(table, row, { refresh = null, label = '' } = {}) {
  if (!row || row.id == null) return null
  const plan = deletePlan(table, row)
  run('DELETE FROM ' + plan.table + ' WHERE id = ?', [row.id])
  const entry = { ...plan, label: label || plan.label, refresh, at: Date.now(), token: Math.random().toString(36).slice(2) }
  if (listener) listener(entry)
  if (refresh) refresh()
  return entry
}

export function restoreRow(entry) {
  if (!entry) return false
  try {
    run(entry.undo.sql, entry.undo.params)
    if (entry.refresh) entry.refresh()
    return true
  } catch (e) {
    return false
  }
}
