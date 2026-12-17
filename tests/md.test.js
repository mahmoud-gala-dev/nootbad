import { describe, it, expect } from 'vitest'
import { renderMarkdown, toggleTaskLine, countTasks, isTaskLine } from '../src/md.js'

describe('checklists in a note', () => {
  it('renders a checkbox with its line index', () => {
    const html = renderMarkdown('دفعة عميل\n- [ ] العربون 50%')
    expect(html).toContain('class="cb md-task"')
    expect(html).toContain('data-task-line="1"')
    expect(html).toContain('aria-checked="false"')
    expect(html).toContain('العربون 50%')
  })

  it('marks a done line', () => {
    const html = renderMarkdown('- [x] التصميم الأولي')
    expect(html).toContain('cb md-task is-on')
    expect(html).toContain('aria-checked="true"')
  })

  it('keeps an empty label as an empty cell instead of dropping the line', () => {
    const html = renderMarkdown('- [ ] ')
    expect(html).toContain('md-task')
    expect(html).toContain('<span class="cb-label"></span>')
  })

  it('accepts both bullet markers and indentation', () => {
    expect(isTaskLine('* [ ] شيء')).toBe(true)
    expect(isTaskLine('  - [x] شيء')).toBe(true)
    expect(isTaskLine('- شيء')).toBe(false)
    expect(renderMarkdown('  * [ ] متأخر').split('\n')[0]).toContain('data-task-line="0"')
  })

  it('leaves a code block alone', () => {
    const html = renderMarkdown('```\n- [ ] ليست مهمة\n```')
    expect(html).not.toContain('md-task')
  })
})

describe('toggling a checklist line', () => {
  const note = 'عنوان\n- [ ] أول\n* [x] تاني\n- [ ] تالت'

  it('flips only the line asked for', () => {
    const next = toggleTaskLine(note, 1)
    expect(next).toBe('عنوان\n- [x] أول\n* [x] تاني\n- [ ] تالت')
  })

  it('flips back from done to open and keeps the bullet marker', () => {
    const next = toggleTaskLine(note, 2)
    expect(next).toBe('عنوان\n- [ ] أول\n* [ ] تاني\n- [ ] تالت')
  })

  it('is its own inverse', () => {
    expect(toggleTaskLine(toggleTaskLine(note, 1), 1)).toBe(note)
  })

  it('returns the note unchanged for a line that is not a checklist', () => {
    expect(toggleTaskLine(note, 0)).toBe(note)
    expect(toggleTaskLine(note, 99)).toBe(note)
    expect(toggleTaskLine('', 0)).toBe('')
  })
})

describe('counting a note checklist', () => {
  it('counts done and total', () => {
    expect(countTasks('- [ ] a\n- [x] b\n- [X] c\nعادي')).toEqual({ total: 3, done: 2 })
    expect(countTasks('')).toEqual({ total: 0, done: 0 })
  })
})
