// Numbered schema migrations. Every change to the shape of the database is a
// new entry at the end of the list. Entries that already shipped are never
// edited: an old backup carries its own user_version, and the runner brings it
// forward one step at a time.

const CORE = `
CREATE TABLE IF NOT EXISTS notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '',
  pinned INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS media (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '',
  mime TEXT NOT NULL DEFAULT '',
  blob_key TEXT NOT NULL,
  size INTEGER NOT NULL DEFAULT 0,
  duration REAL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS links (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  url TEXT NOT NULL,
  platform TEXT NOT NULL DEFAULT 'web',
  title TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL DEFAULT '',
  thumb TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);
CREATE TABLE IF NOT EXISTS note_revisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  note_id INTEGER NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '',
  folder TEXT NOT NULL DEFAULT '',
  saved_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS session_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  item_id INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS prompts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '',
  uses INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS snippets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL DEFAULT '',
  lang TEXT NOT NULL DEFAULT 'javascript',
  code TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS dhikr (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL DEFAULT '',
  count INTEGER NOT NULL DEFAULT 0,
  target INTEGER NOT NULL DEFAULT 33,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS markers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  link_id INTEGER NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  t_seconds INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS external_apps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS error_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  error TEXT NOT NULL DEFAULT '',
  context TEXT NOT NULL DEFAULT '',
  solution TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '',
  solved INTEGER NOT NULL DEFAULT 0,
  uses INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ideas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  text TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT 'idea',
  status TEXT NOT NULL DEFAULT 'new',
  tags TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS project_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  kind TEXT NOT NULL DEFAULT 'note',
  text TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  done INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ask_cards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '',
  folder TEXT NOT NULL DEFAULT '',
  pinned INTEGER NOT NULL DEFAULT 0,
  archived INTEGER NOT NULL DEFAULT 0,
  dir TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ask_folders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS focus_tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL DEFAULT '',
  done INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS focus_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER,
  mode TEXT NOT NULL DEFAULT 'timer',
  seconds INTEGER NOT NULL DEFAULT 0,
  started_at TEXT NOT NULL,
  ended_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS work_hours (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  day TEXT NOT NULL DEFAULT '',
  start TEXT NOT NULL DEFAULT '',
  finish TEXT NOT NULL DEFAULT '',
  brk INTEGER NOT NULL DEFAULT 0,
  minutes INTEGER NOT NULL DEFAULT 0,
  task TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS providers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pid TEXT NOT NULL UNIQUE,
  api_key TEXT NOT NULL DEFAULT '',
  account_id TEXT NOT NULL DEFAULT '',
  base_url TEXT NOT NULL DEFAULT '',
  model TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'untested',
  last_test TEXT NOT NULL DEFAULT '',
  last_error TEXT NOT NULL DEFAULT '',
  latency INTEGER NOT NULL DEFAULT 0,
  answered_model TEXT NOT NULL DEFAULT '',
  chain_pos INTEGER NOT NULL DEFAULT 50,
  enabled INTEGER NOT NULL DEFAULT 0
);
`

// Tables the six new tools brought in. A password is never stored, so Password
// Forge has no table here on purpose.
const TOOL_TABLES = `
CREATE TABLE IF NOT EXISTS api_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL DEFAULT '',
  method TEXT NOT NULL DEFAULT 'GET',
  url TEXT NOT NULL DEFAULT '',
  headers TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS api_responses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id INTEGER NOT NULL,
  status INTEGER NOT NULL DEFAULT 0,
  ms INTEGER NOT NULL DEFAULT 0,
  headers TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS clipboard_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL DEFAULT 'text',
  text TEXT NOT NULL DEFAULT '',
  pinned INTEGER NOT NULL DEFAULT 0,
  uses INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sql_snippets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL DEFAULT '',
  sql TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS glossary_terms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  en TEXT NOT NULL DEFAULT '',
  ar TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tokens_seen (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  label TEXT NOT NULL DEFAULT '',
  payload TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
`

// The audio-to-text tool keeps every transcript here: the text he edited, the
// raw machine text, and the timed segments the subtitle export needs.
const VOICE_TABLES = `
CREATE TABLE IF NOT EXISTS transcripts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL DEFAULT '',
  text TEXT NOT NULL DEFAULT '',
  original TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL DEFAULT '',
  duration REAL NOT NULL DEFAULT 0,
  engine TEXT NOT NULL DEFAULT '',
  model TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT '',
  segments TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`

// Several keys per provider: the old single row per provider lives on in
// ai_keys, so a second key can sit behind the first and take over on a 429.
const TG_TABLES = `
CREATE TABLE IF NOT EXISTS tg_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  direction TEXT NOT NULL DEFAULT 'in',
  chat_id TEXT NOT NULL DEFAULT '',
  text TEXT NOT NULL DEFAULT '',
  mode TEXT NOT NULL DEFAULT '',
  at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tg_skills (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL DEFAULT '',
  prompt TEXT NOT NULL DEFAULT '',
  builtin INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
`;

const AI_KEY_TABLES = `
CREATE TABLE IF NOT EXISTS ai_keys (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pid TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  api_key TEXT NOT NULL DEFAULT '',
  account_id TEXT NOT NULL DEFAULT '',
  base_url TEXT NOT NULL DEFAULT '',
  model TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'untested',
  last_test TEXT NOT NULL DEFAULT '',
  last_error TEXT NOT NULL DEFAULT '',
  latency INTEGER NOT NULL DEFAULT 0,
  answered_model TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ai_keys_pid ON ai_keys (pid, id);
`

export const MIGRATIONS = [
  { version: 1, name: 'core tables', up: (db) => db.run(CORE) },
  {
    version: 2,
    name: 'note folders, transcripts, reminders, image text',
    up: (db) => {
      addColumn(db, 'notes', 'folder', "TEXT NOT NULL DEFAULT ''")
      addColumn(db, 'media', 'transcript', "TEXT NOT NULL DEFAULT ''")
      addColumn(db, 'links', 'category', "TEXT NOT NULL DEFAULT ''")
      addColumn(db, 'links', 'snapshot', "TEXT NOT NULL DEFAULT ''")
      addColumn(db, 'notes', 'reminder_at', "TEXT NOT NULL DEFAULT ''")
      addColumn(db, 'notes', 'reminder_done', "INTEGER NOT NULL DEFAULT 0")
      addColumn(db, 'media', 'summary', "TEXT NOT NULL DEFAULT ''")
      addColumn(db, 'media', 'ocr', "TEXT NOT NULL DEFAULT ''")
    },
  },
  { version: 3, name: 'api client, clipboard history, sql sandbox, glossary', up: (db) => db.run(TOOL_TABLES) },
  { version: 4, name: 'audio to text transcripts', up: (db) => db.run(VOICE_TABLES) },
  {
    version: 5,
    name: 'several keys per provider',
    up: (db) => {
      db.run(AI_KEY_TABLES)
      // bring every key that already worked into the new table, and remember
      // which one each provider uses
      const res = db.exec("SELECT pid, api_key, account_id, base_url, model, status, last_test, last_error, latency, answered_model FROM providers")
      if (!res.length) return
      const cols = res[0].columns
      const stamp = new Date().toISOString()
      for (const row of res[0].values) {
        const r = {}
        cols.forEach((c, i) => { r[c] = row[i] })
        if (!String(r.api_key || '').trim()) continue
        db.run('INSERT INTO ai_keys (pid, label, api_key, account_id, base_url, model, status, last_test, last_error, latency, answered_model, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
          [r.pid, '', r.api_key, r.account_id || '', r.base_url || '', r.model || '', r.status || 'untested', r.last_test || '', r.last_error || '', r.latency || 0, r.answered_model || '', stamp])
        const idRes = db.exec('SELECT last_insert_rowid()')
        const id = idRes.length ? idRes[0].values[0][0] : 0
        db.run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", ['ai.key.' + r.pid, String(id)])
      }
    },
  },
  { version: 6, name: 'telegram bot: chat log and skills', up: (db) => db.run(TG_TABLES) },
]

export const LATEST_VERSION = MIGRATIONS[MIGRATIONS.length - 1].version

export function tableColumns(db, table) {
  const res = db.exec('PRAGMA table_info(' + table + ')')
  return res.length ? res[0].values.map((v) => v[1]) : []
}

export function addColumn(db, table, name, def) {
  if (!tableColumns(db, table).includes(name)) db.run('ALTER TABLE ' + table + ' ADD COLUMN ' + name + ' ' + def)
}

export function schemaVersion(db) {
  const res = db.exec('PRAGMA user_version')
  if (!res.length || !res[0].values.length) return 0
  return Number(res[0].values[0][0]) || 0
}

// Runs every migration newer than the database's own user_version, in order,
// and stamps the version after each one so an interrupted run resumes.
export function applyMigrations(db, migrations = MIGRATIONS) {
  const from = schemaVersion(db)
  const applied = []
  for (const m of migrations) {
    if (m.version <= from) continue
    m.up(db)
    db.run('PRAGMA user_version = ' + m.version)
    applied.push(m.version)
  }
  return { from, to: schemaVersion(db), applied }
}
