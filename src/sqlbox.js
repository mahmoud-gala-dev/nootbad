// SQL sandbox: a throwaway database in the page, seeded with two small tables
// so a join or a group by can be tried without touching a client's data.

export const SAMPLE_SEED = `
CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT, city TEXT, since TEXT);
CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER, total REAL, status TEXT, placed_at TEXT);
INSERT INTO customers VALUES (1,'أحمد','القاهرة','2024-02-11'),(2,'منى','الإسكندرية','2024-06-03'),(3,'سيف','طنطا','2025-01-19'),(4,'هبة','القاهرة','2025-03-27');
INSERT INTO orders VALUES (1,1,1500,'paid','2025-11-02'),(2,1,2200,'paid','2025-11-19'),(3,2,900,'open','2025-12-01'),(4,3,4200,'paid','2025-12-04'),(5,2,300,'refunded','2025-12-05'),(6,4,1750,'open','2025-12-08');
`

const WRITE = /^\s*(insert|update|delete|drop|alter|create|attach|detach|pragma|vacuum|reindex)\b/i

export function splitStatements(sql) {
  return String(sql || '')
    .split(/;\s*(?:\n|$)/)
    .map((s) => s.trim())
    .filter(Boolean)
}

export function isReadOnly(sql) {
  return !WRITE.test(String(sql || ''))
}

export function formatCell(v) {
  if (v == null) return ''
  if (v instanceof Uint8Array) return '[' + v.length + ' bytes]'
  return String(v)
}

export function csvFromRows(columns, rows) {
  const cell = (v) => {
    const s = formatCell(v)
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
  }
  const lines = [(columns || []).map(cell).join(',')]
  for (const row of rows || []) lines.push((row || []).map(cell).join(','))
  return lines.join('\n')
}

// sql.js exec returns [{ columns, values }]; the sandbox shows one table per
// statement that returned rows, and a plain message for the rest.
export function tablesFromExec(result) {
  return (result || []).map((r, i) => ({
    index: i,
    columns: r.columns || [],
    values: r.values || [],
    rows: (r.values || []).length,
  }))
}

export function describeError(err, lang = 'ar') {
  const msg = String((err && err.message) || err || '')
  const ar = lang === 'ar'
  if (/no such table/i.test(msg)) return ar ? 'مفيش جدول بالاسم ده — بص على الجداول فوق' : 'no such table'
  if (/syntax error/i.test(msg)) return ar ? 'فيه غلطة في صياغة الاستعلام: ' + msg : 'syntax error: ' + msg
  return msg || (ar ? 'الاستعلام فشل' : 'query failed')
}
