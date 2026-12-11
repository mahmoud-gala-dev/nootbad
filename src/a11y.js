// A label that is only drawn next to a field is invisible to a screen reader.
// This walks a rendered tool and gives every such field the label it already
// shows on screen, once, without touching each tool by hand.

const NAMEABLE = 'input, textarea, select'

function hasName(el) {
  if (el.getAttribute('aria-label')) return true
  if (el.getAttribute('aria-labelledby')) return true
  if (el.getAttribute('title')) return true
  if (el.getAttribute('placeholder')) return true
  const id = el.getAttribute('id')
  if (id && el.ownerDocument.querySelector('label[for="' + id + '"]')) return true
  return false
}

export function labelFields(root) {
  if (!root || !root.querySelectorAll) return 0
  let fixed = 0
  root.querySelectorAll('.field, .form-card, label').forEach((box) => {
    const label = box.querySelector('label')
    const text = label ? String(label.textContent || '').trim() : ''
    if (!text) return
    box.querySelectorAll(NAMEABLE).forEach((el) => {
      if (hasName(el)) return
      el.setAttribute('aria-label', text.slice(0, 80))
      fixed += 1
    })
  })
  return fixed
}

// Buttons that only hold an icon and carry no title get the tool name as a
// last resort, so a screen reader says something rather than nothing.
export function nameIconButtons(root, fallback) {
  if (!root || !root.querySelectorAll) return 0
  let fixed = 0
  root.querySelectorAll('button').forEach((el) => {
    if (String(el.textContent || '').trim()) return
    if (el.getAttribute('aria-label') || el.getAttribute('title')) return
    if (!el.querySelector('svg')) return
    el.setAttribute('aria-label', fallback || 'زر')
    fixed += 1
  })
  return fixed
}

export function auditControls(root) {
  if (!root || !root.querySelectorAll) return []
  const out = []
  root.querySelectorAll('button, ' + NAMEABLE).forEach((el) => {
    const tag = el.tagName.toLowerCase()
    if (tag === 'button') {
      const text = String(el.textContent || '').trim()
      if (text || el.getAttribute('aria-label') || el.getAttribute('title')) return
      out.push(tag)
      return
    }
    if (!hasName(el)) out.push(tag)
  })
  return out
}
