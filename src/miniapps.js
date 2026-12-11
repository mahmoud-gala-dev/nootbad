// Error bank, ideas inbox and mini projects: the rules behind the three small
// apps, kept pure so they can be tested.

const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim()

// ---------- error bank ----------

export function errorMatches(entry, query) {
  const q = clean(query).toLowerCase()
  if (!q) return true
  const hay = [entry.error, entry.context, entry.solution, entry.tags].map(clean).join(' ').toLowerCase()
  return q.split(/\s+/).every((w) => hay.includes(w))
}

export function filterErrors(list, { query = '', view = 'all' } = {}) {
  return (list || [])
    .filter((e) => {
      if (view === 'solved' && !e.solved) return false
      if (view === 'open' && e.solved) return false
      return errorMatches(e, query)
    })
    .sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')))
}

export function errorTitle(entry, max = 70) {
  const first = clean(String((entry && entry.error) || '').split('\n')[0])
  if (!first) return 'خطأ بدون نص'
  return first.length > max ? first.slice(0, max) + '…' : first
}

export function errorCounts(list) {
  const rows = list || []
  return {
    all: rows.length,
    solved: rows.filter((e) => e.solved).length,
    open: rows.filter((e) => !e.solved).length,
  }
}

// ---------- ideas inbox ----------

export const IDEA_STATUS = ['new', 'done', 'later']
export const IDEA_KINDS = ['idea', 'task']

export function filterIdeas(list, { query = '', status = 'all', kind = 'all' } = {}) {
  const q = clean(query).toLowerCase()
  return (list || [])
    .filter((i) => (status === 'all' ? true : i.status === status))
    .filter((i) => (kind === 'all' ? true : i.kind === kind))
    .filter((i) => (!q ? true : clean(i.text).toLowerCase().includes(q) || clean(i.tags).toLowerCase().includes(q)))
    .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
}

export function ideaCounts(list) {
  const rows = list || []
  return {
    all: rows.length,
    new: rows.filter((i) => i.status === 'new').length,
    done: rows.filter((i) => i.status === 'done').length,
    later: rows.filter((i) => i.status === 'later').length,
  }
}

export function ideasToMarkdown(list) {
  return (list || [])
    .map((i) => '- [' + (i.status === 'done' ? 'x' : ' ') + '] ' + clean(i.text) + (i.tags ? ' #' + clean(i.tags).split(/[,\s]+/).join(' #') : ''))
    .join('\n')
}

export function ideasToCsv(list) {
  const cell = (v) => {
    const s = String(v == null ? '' : v)
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
  }
  const lines = ['text,kind,status,tags,created_at']
  for (const i of list || []) lines.push([i.text, i.kind, i.status, i.tags, i.created_at].map(cell).join(','))
  return lines.join('\n')
}

// Task Trellis restores from a "chalkboard-tasks-backup" file: boards, and each
// board holds tasks with a name, a chalk colour and an optional priority.
export const TRELLIS_FORMAT = 'chalkboard-tasks-backup'

export function ideasToTrellisBackup(list, { boardTitle = 'أفكار نوتباد', now = Date.now() } = {}) {
  const stamp = String(now)
  const boardId = 'board-nootbad-' + stamp
  const tasks = (list || [])
    .filter((i) => clean(i.text))
    .map((i, n) => ({
      id: 'task-nootbad-' + stamp + '-' + n,
      name: clean(i.text).slice(0, 180),
      completed: i.status === 'done',
      chalkColor: i.kind === 'task' ? 'yellow' : 'cyan',
      icon: i.kind === 'task' ? '📌' : '💡',
      priority: i.status === 'later' ? 'low' : 'normal',
      createdAt: Date.parse(i.created_at) || now,
    }))
  return {
    format: TRELLIS_FORMAT,
    version: 1,
    exportedAt: new Date(now).toISOString(),
    activeBoardId: boardId,
    boards: [{
      id: boardId,
      title: boardTitle,
      themeId: 'emerald',
      tasks,
      freeNotes: [],
      stickers: [],
      strokes: [],
      links: [],
      workspace: { panX: 0, panY: 0, zoom: 1 },
      createdAt: now,
    }],
  }
}

// ---------- mini projects ----------

export const PROJECT_STATUS = ['active', 'paused', 'done']

export function projectStatusLabel(status, lang = 'ar') {
  const ar = { active: 'شغّال', paused: 'متوقف', done: 'خلص' }
  const en = { active: 'active', paused: 'paused', done: 'done' }
  return (lang === 'ar' ? ar : en)[status] || status
}

export function nextProjectStatus(status) {
  const i = PROJECT_STATUS.indexOf(status)
  return PROJECT_STATUS[(i + 1) % PROJECT_STATUS.length]
}

export function projectItems(items, projectId) {
  const rows = (items || []).filter((i) => Number(i.project_id) === Number(projectId))
  return {
    notes: rows.filter((i) => i.kind === 'note').sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))),
    links: rows.filter((i) => i.kind === 'link').sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))),
  }
}

export function projectProgress(items, projectId) {
  const { notes, links } = projectItems(items, projectId)
  const all = [...notes, ...links]
  const done = all.filter((i) => i.done).length
  return { total: all.length, done, open: all.length - done }
}

export function filterProjects(list, { query = '', status = 'all' } = {}) {
  const q = clean(query).toLowerCase()
  return (list || [])
    .filter((p) => (status === 'all' ? true : p.status === status))
    .filter((p) => (!q ? true : clean(p.name).toLowerCase().includes(q)))
    .sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')))
}

export function hostOf(url) {
  const m = String(url || '').match(/^https?:\/\/([^/?#]+)/i)
  return m ? m[1].replace(/^www\./, '') : ''
}
