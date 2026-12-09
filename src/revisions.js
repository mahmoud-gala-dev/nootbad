import { all, run, nowISO } from './db.js'

const lastAt = {}
export const REVISION_GAP_MS = 60000
export const REVISION_KEEP = 30

// A revision is due when the content changed and the last snapshot for that note is older than the gap.
export function snapshotDue({ last, draft, lastAtMs, nowMs, gapMs = REVISION_GAP_MS }) {
  if (lastAtMs && nowMs - lastAtMs <= gapMs) return false
  if (!last) return true
  return (last.body || '') !== (draft.body || '') || (last.title || '') !== (draft.title || '')
}

export function listRevisions(noteId, limit = REVISION_KEEP) {
  return all('SELECT * FROM note_revisions WHERE note_id = ? ORDER BY id DESC LIMIT ?', [noteId, limit])
}

export function saveRevision(noteId, draft, nowMs = Date.now()) {
  if (!noteId) return false
  const last = all('SELECT * FROM note_revisions WHERE note_id = ? ORDER BY id DESC LIMIT 1', [noteId])[0]
  if (!snapshotDue({ last, draft, lastAtMs: lastAt[noteId], nowMs })) return false
  lastAt[noteId] = nowMs
  run('INSERT INTO note_revisions (note_id, title, body, tags, folder, saved_at) VALUES (?,?,?,?,?,?)',
    [noteId, draft.title || '', draft.body || '', draft.tags || '', draft.folder || '', nowISO()])
  run('DELETE FROM note_revisions WHERE note_id = ? AND id NOT IN (SELECT id FROM note_revisions WHERE note_id = ? ORDER BY id DESC LIMIT ?)',
    [noteId, noteId, REVISION_KEEP])
  return true
}

export function restoreRevision(noteId, rev) {
  if (!noteId || !rev) return false
  run('UPDATE notes SET title = ?, body = ?, tags = ?, folder = ?, updated_at = ? WHERE id = ?',
    [rev.title || '', rev.body || '', rev.tags || '', rev.folder || '', nowISO(), noteId])
  return true
}

export function resetRevisionClock() {
  Object.keys(lastAt).forEach((k) => delete lastAt[k])
}
