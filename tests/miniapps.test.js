import { describe, it, expect } from 'vitest'
import {
  filterErrors, errorCounts, errorTitle, filterIdeas, ideaCounts, ideasToMarkdown,
  ideasToCsv, ideasToTrellisBackup, projectStatusLabel, nextProjectStatus,
  projectItems, projectProgress, filterProjects, hostOf, TRELLIS_FORMAT,
} from '../src/miniapps.js'

describe('error bank', () => {
  const rows = [
    { id: 1, error: 'TypeError: x is undefined', solution: 'check the prop', tags: 'react', context: 'notepad', solved: 1, updated_at: '2026-12-11T10:00:00.000Z' },
    { id: 2, error: 'CORS blocked', solution: '', tags: '', context: '', solved: 0, updated_at: '2026-12-11T11:00:00.000Z' },
  ]

  it('searches the error, the fix, the tags and the context', () => {
    expect(filterErrors(rows, { query: 'prop' }).map((r) => r.id)).toEqual([1])
    expect(filterErrors(rows, { query: 'notepad' }).map((r) => r.id)).toEqual([1])
    expect(filterErrors(rows, { query: 'CORS' }).map((r) => r.id)).toEqual([2])
  })

  it('filters solved and open', () => {
    expect(filterErrors(rows, { view: 'solved' }).map((r) => r.id)).toEqual([1])
    expect(filterErrors(rows, { view: 'open' }).map((r) => r.id)).toEqual([2])
    expect(errorCounts(rows)).toEqual({ all: 2, solved: 1, open: 1 })
  })

  it('makes a short title out of the first line', () => {
    expect(errorTitle({ error: 'line one\nline two' })).toBe('line one')
    expect(errorTitle({ error: '' })).toBe('خطأ بدون نص')
  })
})

describe('ideas inbox', () => {
  const rows = [
    { id: 1, text: 'فكرة تطبيق', kind: 'idea', status: 'new', tags: '', created_at: '2026-12-11T09:00:00.000Z' },
    { id: 2, text: 'راجع كود', kind: 'task', status: 'done', tags: 'كود', created_at: '2026-12-11T10:00:00.000Z' },
    { id: 3, text: 'لاحقًا', kind: 'task', status: 'later', tags: '', created_at: '2026-12-11T11:00:00.000Z' },
  ]

  it('filters by status, kind and text', () => {
    expect(filterIdeas(rows, { status: 'new' }).map((r) => r.id)).toEqual([1])
    expect(filterIdeas(rows, { kind: 'task' }).map((r) => r.id)).toEqual([3, 2])
    expect(filterIdeas(rows, { query: 'كود' }).map((r) => r.id)).toEqual([2])
    expect(ideaCounts(rows)).toEqual({ all: 3, new: 1, done: 1, later: 1 })
  })

  it('writes a markdown checklist', () => {
    expect(ideasToMarkdown(rows)).toBe('- [ ] فكرة تطبيق\n- [x] راجع كود #كود\n- [ ] لاحقًا')
  })

  it('writes csv with escaped commas', () => {
    const csv = ideasToCsv([{ text: 'a,b', kind: 'idea', status: 'new', tags: '', created_at: 'x' }])
    expect(csv.split('\n')[0]).toBe('text,kind,status,tags,created_at')
    expect(csv.split('\n')[1]).toBe('"a,b",idea,new,,x')
  })

  it('builds a Task Trellis backup file it can import', () => {
    const backup = ideasToTrellisBackup(rows, { now: Date.parse('2026-12-11T12:00:00.000Z') })
    expect(backup.format).toBe(TRELLIS_FORMAT)
    expect(backup.version).toBe(1)
    expect(backup.boards.length).toBe(1)
    const board = backup.boards[0]
    expect(board.themeId).toBe('emerald')
    expect(board.workspace).toEqual({ panX: 0, panY: 0, zoom: 1 })
    expect(board.tasks.map((t) => t.name)).toEqual(['فكرة تطبيق', 'راجع كود', 'لاحقًا'])
    expect(board.tasks[1].completed).toBe(true)
    expect(board.tasks[1].chalkColor).toBe('yellow')
    expect(board.tasks[2].priority).toBe('low')
    expect(backup.activeBoardId).toBe(board.id)
  })
})

describe('mini projects', () => {
  const items = [
    { id: 1, project_id: 1, kind: 'note', text: 'خطوة أولى', done: 0, created_at: 'a' },
    { id: 2, project_id: 1, kind: 'note', text: 'خطوة تانية', done: 1, created_at: 'b' },
    { id: 3, project_id: 1, kind: 'link', text: 'المستودع', url: 'https://github.com/x/y', done: 0, created_at: 'c' },
    { id: 4, project_id: 2, kind: 'note', text: 'مشروع تاني', done: 0, created_at: 'd' },
  ]

  it('splits notes from links per project', () => {
    const p = projectItems(items, 1)
    expect(p.notes.map((n) => n.text)).toEqual(['خطوة أولى', 'خطوة تانية'])
    expect(p.links.map((l) => l.text)).toEqual(['المستودع'])
    expect(projectItems(items, 2).notes.length).toBe(1)
  })

  it('counts progress', () => {
    expect(projectProgress(items, 1)).toEqual({ total: 3, done: 1, open: 2 })
  })

  it('cycles the status', () => {
    expect(nextProjectStatus('active')).toBe('paused')
    expect(nextProjectStatus('paused')).toBe('done')
    expect(nextProjectStatus('done')).toBe('active')
    expect(projectStatusLabel('active')).toBe('شغّال')
    expect(projectStatusLabel('active', 'en')).toBe('active')
  })

  it('filters by name and status', () => {
    const projects = [{ id: 1, name: 'نوتباد', status: 'active', updated_at: 'b' }, { id: 2, name: 'تاسك تريليس', status: 'done', updated_at: 'a' }]
    expect(filterProjects(projects, { query: 'نوتباد' }).map((p) => p.id)).toEqual([1])
    expect(filterProjects(projects, { status: 'done' }).map((p) => p.id)).toEqual([2])
  })

  it('reads a host out of a url', () => {
    expect(hostOf('https://www.github.com/x')).toBe('github.com')
    expect(hostOf('not a url')).toBe('')
  })
})
