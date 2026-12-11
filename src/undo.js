// One delete pattern for every tool: the row is removed, the row it removed is
// kept for a few seconds, and the same toast brings it back.

export const UNDO_MS = 8000

export function createUndo(now = () => Date.now()) {
  let entry = null
  return {
    push(e) { entry = { ...e, at: now() } ; return entry },
    peek() { return entry },
    take() { const e = entry; entry = null; return e },
    clear() { entry = null },
    alive(ms = UNDO_MS) { return !!entry && now() - entry.at <= ms },
    remaining(ms = UNDO_MS) { return entry ? Math.max(0, ms - (now() - entry.at)) : 0 },
  }
}

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/

export function isSafeTable(name) {
  return IDENT.test(String(name || ''))
}

// The exact row that was deleted goes back with its own id and every column,
// so ids that other rows point at keep pointing at the same thing.
export function buildReinsert(table, row) {
  if (!isSafeTable(table)) throw new Error('bad table')
  if (!row || typeof row !== 'object') throw new Error('bad row')
  const cols = Object.keys(row).filter((c) => IDENT.test(c))
  if (!cols.length) throw new Error('empty row')
  const sql = 'INSERT OR REPLACE INTO ' + table + ' (' + cols.join(', ') + ') VALUES (' + cols.map(() => '?').join(', ') + ')'
  return { sql, params: cols.map((c) => row[c]) }
}

// What the toast needs: the delete to run now and the insert that undoes it.
export function deletePlan(table, row) {
  const back = buildReinsert(table, row)
  return {
    table,
    row,
    undo: back,
    label: String(row.title || row.name || row.text || row.error || row.url || '').slice(0, 60),
  }
}
