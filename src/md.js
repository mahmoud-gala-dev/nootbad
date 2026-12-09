const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export function renderMarkdown(src) {
  const lines = esc(src || '').split('\n')
  const out = []
  let inCode = false
  for (const raw of lines) {
    if (/^```/.test(raw)) {
      inCode = !inCode
      out.push(inCode ? '<pre><code>' : '</code></pre>')
      continue
    }
    if (inCode) { out.push(raw + '\n'); continue }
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
