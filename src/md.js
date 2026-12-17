const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// A checklist line: "- [ ] milk" or "* [x] bread". The bracket holds one space
// or an x, which is what GitHub's own reader accepts, so a note stays portable.
const TASK = /^(\s*)([-*])\s+\[([ xX])\]\s?(.*)$/

const TICK = '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" focusable="false"><path d="M3 8.4l3.1 3.1L13 4.9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'

export function isTaskLine(line) {
  return TASK.test(String(line == null ? '' : line))
}

// Flip one checklist line between done and not done. Everything else in the note
// stays byte for byte, so the change is the smallest possible edit to the text.
export function toggleTaskLine(text, index) {
  const lines = String(text == null ? '' : text).split('\n')
  if (!Number.isInteger(index) || index < 0 || index >= lines.length) return String(text == null ? '' : text)
  if (!TASK.test(lines[index])) return lines.join('\n')
  lines[index] = lines[index].replace(/\[([ xX])\]/, (_all, mark) => '[' + (mark.toLowerCase() === 'x' ? ' ' : 'x') + ']')
  return lines.join('\n')
}

export function countTasks(text) {
  let total = 0
  let done = 0
  for (const line of String(text == null ? '' : text).split('\n')) {
    const match = line.match(TASK)
    if (!match) continue
    total += 1
    if (match[3].toLowerCase() === 'x') done += 1
  }
  return { total, done }
}

export function renderMarkdown(src) {
  const lines = esc(src || '').split('\n')
  const out = []
  let inCode = false
  for (let index = 0; index < lines.length; index += 1) {
    const raw = lines[index]
    if (/^```/.test(raw)) {
      inCode = !inCode
      out.push(inCode ? '<pre><code>' : '</code></pre>')
      continue
    }
    if (inCode) { out.push(raw + '\n'); continue }
    const task = raw.match(TASK)
    if (task) {
      const on = task[3].toLowerCase() === 'x'
      out.push(
        '<div class="cb md-task' + (on ? ' is-on' : '') + '" role="checkbox" aria-checked="' + (on ? 'true' : 'false') +
        '" tabindex="0" data-task-line="' + index + '">' +
        '<span class="cb-box">' + TICK + '</span>' +
        '<span class="cb-label">' + task[4] + '</span>' +
        '</div>'
      )
      continue
    }
    let line = raw
    line = line.replace(/`([^`]+)`/g, '<code>$1</code>')
    line = line.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    line = line.replace(/~~([^~]+)~~/g, '<del>$1</del>')
    line = line.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
    line = line.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>')
    if (/^###\s+/.test(line)) { out.push('<h3>' + line.slice(4) + '</h3>'); continue }
    if (/^##\s+/.test(line)) { out.push('<h2>' + line.slice(3) + '</h2>'); continue }
    if (/^#\s+/.test(line)) { out.push('<h1>' + line.slice(2) + '</h1>'); continue }
    if (/^&gt;\s?/.test(line)) { out.push('<blockquote>' + line.replace(/^&gt;\s?/, '') + '</blockquote>'); continue }
    if (/^([-*])\s+/.test(line)) { out.push('<li>' + line.replace(/^([-*])\s+/, '') + '</li>'); continue }
    if (/^\d+\.\s+/.test(line)) { out.push('<li>' + line.replace(/^\d+\.\s+/, '') + '</li>'); continue }
    if (/^-{3,}$/.test(line)) { out.push('<hr/>'); continue }
    if (line.trim() === '') { out.push('<div class="md-gap"></div>'); continue }
    out.push('<p>' + line + '</p>')
  }
  return out.join('\n')
}
