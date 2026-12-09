// Pure reminder logic, kept out of the React tree so it can be tested.
export function dueNotes(rows, nowIso) {
  const now = String(nowIso || '')
  return (rows || []).filter((n) => n && !n.reminder_done && n.reminder_at && String(n.reminder_at) <= now)
}

export function isDue(note, nowIso) {
  if (!note || note.reminder_done) return false
  if (!note.reminder_at) return false
  return String(note.reminder_at) <= String(nowIso || '')
}
