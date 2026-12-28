import React from 'react'
import { useApp } from '../ctx.jsx'
import { all, run, one, nowISO } from '../db.js'
import { encryptText, decryptText, vaultUnlocked, vaultExists } from '../vault.js'
import { byPid, PROVIDERS, resolvedBase } from '../providers.js'
import { askAI } from '../ai.js'
import * as T from '../tgbot.js'
import { PlayIcon, SparkIcon, PlusIcon, TrashIcon, CheckIcon, CopyIcon, LinkIcon } from '../icons.jsx'

const TG_LABEL = 'بوت تليجرام'
const PROVIDER_IDS = ['gemini', 'groq', 'openrouter']

const getS = (key) => { try { const r = one('SELECT value FROM settings WHERE key = ?', [key]); return r ? r.value : '' } catch (e) { return '' } }
const setS = (key, value) => { try { run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, String(value)]) } catch (e) {} }

function keyRow(pid) {
  try { return all('SELECT * FROM ai_keys WHERE label = ? AND pid = ? ORDER BY id DESC', [TG_LABEL, pid])[0] || null } catch (e) { return null }
}

function logRow(direction, chatId, text, mode) {
  try { run('INSERT INTO tg_messages (direction, chat_id, text, mode, at) VALUES (?,?,?,?,?)', [direction, String(chatId || ''), String(text || ''), mode || '', nowISO()]) } catch (e) {}
}

async function tgCall(token, method, payload, signal) {
  const res = await fetch(T.TG_API + '/bot' + token + '/' + method, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload || {}),
    signal,
  })
  const raw = await res.text()
  let json = null
  try { json = JSON.parse(raw) } catch (e) {}
  if (!json || json.ok !== true) {
    const err = new Error((json && json.description) || 'HTTP ' + res.status)
    err.code = (json && json.error_code) || res.status
    throw err
  }
  return json.result
}

export default function TelegramBot() {
  const { lang, openItem } = useApp()
  const ar = lang === 'ar'
  const [token, setToken] = React.useState('')
  const [tokenDraft, setTokenDraft] = React.useState('')
  const [provider, setProvider] = React.useState('gemini')
  const [model, setModel] = React.useState('')
  const [basePrompt, setBasePrompt] = React.useState('')
  const [hasKey, setHasKey] = React.useState(false)
  const [keyMask, setKeyMask] = React.useState('')
  const [keyDraft, setKeyDraft] = React.useState('')
  const [editingKey, setEditingKey] = React.useState(false)
  const [running, setRunning] = React.useState(false)
  const [polling, setPolling] = React.useState(false)
  const [lastError, setLastError] = React.useState('')
  const [log, setLog] = React.useState([])
  const [mode, setMode] = React.useState('ask')
  const [skills, setSkills] = React.useState([])
  const [skill, setSkill] = React.useState('')
  const [adding, setAdding] = React.useState(false)
  const [draft, setDraft] = React.useState({ name: '', prompt: '' })
  const [owner, setOwner] = React.useState('')
  const [botName, setBotName] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const [note, setNote] = React.useState('')
  const [probe, setProbe] = React.useState({ q: '', a: '', busy: false })
  const [tab, setTab] = React.useState('chat')

  const abortRef = React.useRef(null)
  const runRef = React.useRef(false)
  const stateRef = React.useRef({ mode: 'ask', skill: '', history: [], prompt: '', provider: 'gemini', model: '', token: '' })
  const logEnd = React.useRef(null)

  const refreshLog = React.useCallback(() => {
    try {
      const rows = all('SELECT * FROM tg_messages ORDER BY id DESC LIMIT 40')
      setLog(rows.reverse())
    } catch (e) { setLog([]) }
  }, [])

  const loadSkills = React.useCallback(() => {
    let rows = []
    try { rows = all('SELECT * FROM tg_skills ORDER BY builtin DESC, id') } catch (e) { rows = [] }
    if (!rows.length) {
      const stamp = nowISO()
      for (const s of T.BUILTIN_SKILLS) {
        try { run('INSERT INTO tg_skills (name, prompt, builtin, created_at) VALUES (?,?,1,?)', [s.name, s.prompt, stamp]) } catch (e) {}
      }
      try { rows = all('SELECT * FROM tg_skills ORDER BY builtin DESC, id') } catch (e) { rows = [] }
    }
    setSkills(rows)
  }, [])

  React.useEffect(() => {
    const storedToken = getS('tg.token')
    if (storedToken) {
      if (String(storedToken).startsWith('enc1.') && vaultUnlocked()) {
        decryptText(storedToken).then((plain) => { setToken(plain); stateRef.current.token = plain }).catch(() => {})
      } else if (!String(storedToken).startsWith('enc1.')) {
        setToken(storedToken); stateRef.current.token = storedToken
      }
    }
    const p = getS('tg.provider') || 'gemini'
    const m = getS('tg.model') || ''
    const pr = getS('tg.prompt') || ''
    const md = getS('tg.mode') || 'ask'
    const sk = getS('tg.skill') || ''
    const ow = getS('tg.owner') || ''
    setProvider(p); setModel(m); setBasePrompt(pr); setMode(md); setSkill(sk); setOwner(ow)
    stateRef.current = { ...stateRef.current, provider: p, model: m, prompt: pr, mode: md, skill: sk }
    const row = keyRow(p)
    setHasKey(!!row)
    setKeyMask(row ? '••••••' + String(row.api_key || '').slice(-4) : '')
    loadSkills()
    refreshLog()
  }, [loadSkills, refreshLog])

  React.useEffect(() => { logEnd.current?.scrollIntoView?.({ block: 'end' }) }, [log.length])

  React.useEffect(() => () => { runRef.current = false; if (abortRef.current) abortRef.current.abort() }, [])

  const providerDef = byPid(provider) || PROVIDERS[0]
  const status = T.describeStatus({ running, token, lastError, polling })
  const ready = T.readiness({ token, provider, hasKey })

  const saveToken = async () => {
    const v = tokenDraft.trim()
    if (!v) return
    if (!/^\d{6,}:[\w-]{20,}$/.test(v)) { setNote(ar ? 'شكل التوكن مش صح — لازم يبقى زي 123456789:AA…' : 'token looks wrong'); return }
    let stored = v
    if (vaultUnlocked()) {
      try { stored = await encryptText(v) } catch (e) { stored = v }
    } else if (vaultExists()) {
      setNote(ar ? 'الخزنة مقفولة — افتحها الأول من الإعدادات عشان التوكن يتخزن مشفّر' : 'vault is locked')
      return
    }
    setS('tg.token', stored)
    setToken(v); stateRef.current.token = v
    setTokenDraft('')
    setNote(ar ? 'التوكن اتحفظ' : 'token saved')
    setTimeout(() => setNote(''), 1800)
  }

  const clearToken = () => {
    setS('tg.token', '')
    setToken(''); stateRef.current.token = ''
    setBotName('')
    setNote(ar ? 'التوكن اتمسح' : 'token cleared')
  }

  const saveKey = async () => {
    const v = keyDraft.trim()
    if (!v) return
    if (!vaultUnlocked()) {
      setNote(ar ? 'افتح الخزنة الأول — المفتاح بيتخزن مشفّر جواها' : 'unlock the vault first')
      return
    }
    setBusy(true)
    try {
      const enc = await encryptText(v)
      const row = keyRow(provider)
      if (row) run('UPDATE ai_keys SET api_key = ?, model = ?, label = ? WHERE id = ?', [enc, model || providerDef.model, TG_LABEL, row.id])
      else run('INSERT INTO ai_keys (pid, label, api_key, account_id, base_url, model, status, last_test, last_error, latency, answered_model, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
        [provider, TG_LABEL, enc, '', '', model || providerDef.model, 'untested', '', '', 0, '', nowISO()])
      setHasKey(true)
      setKeyMask('••••••' + v.slice(-4))
      setKeyDraft('')
      setEditingKey(false)
      setNote(ar ? 'المفتاح اتحفظ مشفّر في الخزنة' : 'key saved in the vault')
      setTimeout(() => setNote(''), 2200)
    } catch (e) {
      setNote(ar ? 'مش قادر أحفظ المفتاح: ' + (e.message || '') : 'could not save the key')
    } finally { setBusy(false) }
  }

  const forgetKey = () => {
    const row = keyRow(provider)
    if (row) { try { run('DELETE FROM ai_keys WHERE id = ?', [row.id]) } catch (e) {} }
    setHasKey(false); setKeyMask('')
    setNote(ar ? 'المفتاح اتمسح من الخزنة' : 'key removed')
  }

  const pickProvider = (pid) => {
    setProvider(pid); stateRef.current.provider = pid
    setS('tg.provider', pid)
    const row = keyRow(pid)
    setHasKey(!!row)
    setKeyMask(row ? '••••••' + String(row.api_key || '').slice(-4) : '')
    if (!model) { const d = (byPid(pid) || {}).model || ''; setModel(d); stateRef.current.model = d; setS('tg.model', d) }
  }

  const pickMode = (m) => { setMode(m); stateRef.current.mode = m; setS('tg.mode', m) }
  const pickSkill = (name) => { setSkill(name); stateRef.current.skill = name; setS('tg.skill', name) }
  const savePrompt = (v) => { setBasePrompt(v); stateRef.current.prompt = v; setS('tg.prompt', v) }

  const addSkill = () => {
    const name = draft.name.trim()
    const prompt = draft.prompt.trim()
    if (!name || !prompt) return
    try { run('INSERT INTO tg_skills (name, prompt, builtin, created_at) VALUES (?,?,0,?)', [name, prompt, nowISO()]) } catch (e) {}
    setDraft({ name: '', prompt: '' })
    setAdding(false)
    loadSkills()
  }

  const removeSkill = (row) => {
    if (row.builtin) return
    try { run('DELETE FROM tg_skills WHERE id = ?', [row.id]) } catch (e) {}
    if (skill === row.name) pickSkill('')
    loadSkills()
  }

  const skillPrompt = React.useCallback((name) => {
    const found = (skills || []).find((s) => s.name === name)
    return found ? found.prompt : ''
  }, [skills])

  const answer = React.useCallback(async (text, m, sk) => {
    const system = T.buildSystem({ basePrompt: stateRef.current.prompt, mode: m, skillPrompt: skillPrompt(sk) })
    const row = keyRow(stateRef.current.provider)
    const history = stateRef.current.history || []
    const messages = history.concat([{ role: 'user', text }])
    if (row && vaultUnlocked()) {
      let key = ''
      try { key = await decryptText(row.api_key) } catch (e) { key = '' }
      if (key) {
        const def = byPid(row.pid) || {}
        const res = await T.askProvider({
          base: resolvedBase(row) || def.base,
          apiKey: key,
          model: stateRef.current.model || row.model || def.model,
          system,
          messages,
        })
        if (res.ok) return { ok: true, text: res.text }
        return { ok: false, error: res.error }
      }
    }
    const folded = messages.map((x) => (x.role === 'assistant' ? 'المساعد: ' : 'المستخدم: ') + x.text).join('\n\n')
    const res = await askAI(folded, { system, maxTokens: 900 })
    if (res && res.ok) return { ok: true, text: res.text }
    return { ok: false, error: (res && res.error) || 'مفيش مزوّد مجهّز' }
  }, [skillPrompt])

  const replyTo = React.useCallback(async (chatId, text, m) => {
    const parts = T.splitText(text, T.MAX_LEN)
    for (const part of parts) {
      await tgCall(stateRef.current.token, 'sendMessage', { chat_id: chatId, text: part })
      logRow('out', chatId, part, m)
    }
    refreshLog()
  }, [refreshLog])

  const handle = React.useCallback(async (msg) => {
    const claim = T.claimChat(getS('tg.owner'), msg.chatId)
    if (claim.claimed) { setS('tg.owner', claim.owner); setOwner(claim.owner) }
    if (!claim.allowed) {
      try { await replyTo(msg.chatId, ar ? '🔒 البوت ده شخصي ومقفول على صاحبه.' : 'this bot is private', mode) } catch (e) {}
      return
    }
    logRow('in', msg.chatId, msg.text || '(رسالة مش نصية)', mode)
    refreshLog()
    const plan = T.planFor(msg.text, { mode })
    const m = mode
    try {
      if (plan.kind === 'empty') { await replyTo(msg.chatId, ar ? 'ابعت رسالة نصية 🙏' : 'send a text message', m); return }
      if (plan.kind === 'menu' || plan.kind === 'help') {
        const lines = [
          ar ? 'أهلاً 👋 اختار وضع من تحت وابعت رسالتك:' : 'pick a mode and send your message:',
          ...T.MODE_ORDER.map((k) => '• ' + T.MODES[k].label + ' — ' + T.MODES[k].hint),
          '',
          ar ? 'الأوامر: /clear مسح، /skill سكيلز، /settings إعدادات' : '/clear /skill /settings',
        ]
        await replyTo(msg.chatId, lines.join('\n'), m)
        return
      }
      if (plan.kind === 'clear') { stateRef.current.history = []; await replyTo(msg.chatId, ar ? '🧹 اتمسح.' : 'cleared', m); return }
      if (plan.kind === 'skills') {
        await replyTo(msg.chatId, (ar ? '🧠 السكيلز: ' : 'skills: ') + skills.map((s) => s.name).join(' · ') + '\n' + (ar ? 'الحالي: ' : 'active: ') + (skill || '—'), m)
        return
      }
      if (plan.kind === 'settings' || plan.kind === 'me') {
        await replyTo(msg.chatId, [ar ? '⚙️ الإعدادات من نافذة نوتباد.' : 'settings live in nootbad.', ar ? 'الشات: ' : 'chat: ' + msg.chatId, ar ? 'المزود: ' : 'provider: ' + provider + ' / ' + (model || providerDef.model), ar ? 'المفتاح: ' : 'key: ' + (hasKey ? '✓' : '✗')].join('\n'), m)
        return
      }
      if (plan.kind === 'web-bad-url') { await replyTo(msg.chatId, ar ? 'ابعت لينك كامل يبدأ بـ http:// أو https://' : 'send a full link', m); return }
      if (plan.kind === 'web') {
        let body = ''
        try {
          const res = await fetch(plan.url)
          const html = await res.text()
          body = html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 8000)
        } catch (e) {
          await replyTo(msg.chatId, ar ? 'مش قادر أفتح اللينك من المتصفح (الصفحة مش بتسمح بالقراءة من موقع تاني). الصق نص الصفحة هنا وأنا ألخصه.' : 'cannot read that page from the browser — paste its text instead.', m)
          return
        }
        const out = await answer((ar ? 'اللينك: ' : 'link: ') + plan.url + '\n\n' + body, m, skill)
        await replyTo(msg.chatId, out.ok ? out.text : '⚠️ ' + out.error, m)
        stateRef.current.history = T.pushHistory(T.pushHistory(stateRef.current.history, 'user', plan.url), 'assistant', out.ok ? out.text : '')
        return
      }
      const out = await answer(plan.text, m, skill)
      if (!out.ok) { await replyTo(msg.chatId, '⚠️ ' + out.error, m); return }
      stateRef.current.history = T.pushHistory(T.pushHistory(stateRef.current.history, 'user', plan.text), 'assistant', out.text)
      await replyTo(msg.chatId, out.text, m)
    } catch (e) {
      setLastError(String(e.message || e))
      try { await replyTo(msg.chatId, '⚠️ ' + (e.message || 'خطأ'), m) } catch (e2) {}
    }
  }, [answer, ar, hasKey, mode, model, provider, providerDef.model, refreshLog, replyTo, skill, skills])

  const loop = React.useCallback(async () => {
    let offset = Number(getS('tg.offset')) || 0
    while (runRef.current) {
      const tokenNow = stateRef.current.token
      if (!tokenNow) { setLastError(ar ? 'مفيش توكن' : 'no token'); break }
      try {
        setPolling(true)
        const res = await fetch(T.TG_API + '/bot' + tokenNow + '/getUpdates', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ offset, timeout: 25, allowed_updates: ['message'] }),
          signal: abortRef.current ? abortRef.current.signal : undefined,
        })
        const raw = await res.text()
        let json = null
        try { json = JSON.parse(raw) } catch (e) {}
        const read = T.readUpdates(json, offset)
        if (!read.ok) {
          setLastError(read.code === 401 || read.code === 404 ? (ar ? 'تليجرام رفض التوكن' : 'telegram rejected the token') : read.error)
          await new Promise((r) => setTimeout(r, 4000))
          continue
        }
        setLastError('')
        offset = read.offset
        setS('tg.offset', String(offset))
        for (const u of read.updates) {
          const msg = T.pickMessage(u)
          if (msg) await handle(msg)
        }
      } catch (e) {
        if (!runRef.current || (e && e.name === 'AbortError')) break
        setLastError(String(e.message || e))
        await new Promise((r) => setTimeout(r, 3000))
      } finally {
        setPolling(false)
      }
    }
    setPolling(false)
  }, [ar, handle])

  const start = async () => {
    if (!ready.ready) { setNote(ar ? 'ناقص: ' + ready.missing.join(' / ') : 'missing: ' + ready.missing.join(', ')); return }
    runRef.current = true
    abortRef.current = typeof AbortController === 'function' ? new AbortController() : null
    setRunning(true)
    setNote('')
    try {
      const me = await tgCall(stateRef.current.token, 'getMe', {}, abortRef.current ? abortRef.current.signal : undefined)
      setBotName('@' + (me.username || me.first_name || ''))
    } catch (e) {
      setLastError(String(e.message || e))
    }
    loop()
  }

  const stop = () => {
    runRef.current = false
    if (abortRef.current) abortRef.current.abort()
    abortRef.current = null
    setRunning(false)
    setPolling(false)
  }

  const probeAsk = async () => {
    const q = probe.q.trim()
    if (!q) return
    setProbe((p) => ({ ...p, busy: true, a: '' }))
    const out = await answer(q, mode, skill)
    setProbe((p) => ({ ...p, busy: false, a: out.ok ? out.text : '⚠️ ' + out.error }))
  }

  const clearLog = () => { try { run('DELETE FROM tg_messages') } catch (e) {} refreshLog() }

  const tone = status.tone === 'on' ? '#22c55e' : status.tone === 'error' ? '#ef4444' : 'var(--muted)'

  return (
    <div className="pane grow" style={{ display: 'grid', gridTemplateRows: 'auto auto 1fr', minHeight: 0 }}>
      <div className="row" style={{ gap: 8, padding: '10px 12px', borderBottom: '1px solid var(--border)', alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ width: 9, height: 9, borderRadius: 9, background: tone, display: 'inline-block' }} aria-hidden="true" />
        <strong data-test="tg-status" style={{ fontSize: 13 }}>{status.text}</strong>
        {botName && <span className="chip">{botName}</span>}
        {running ? (
          <button className="btn sm danger" onClick={stop}>{ar ? 'إيقاف' : 'stop'}</button>
        ) : (
          <button className="btn sm primary" data-test="tg-start" onClick={start} disabled={!ready.ready}><PlayIcon size={12} /> {ar ? 'تشغيل' : 'start'}</button>
        )}
        <span className="grow" />
        <div className="seg">
          <button className={tab === 'chat' ? 'on' : ''} onClick={() => setTab('chat')}>{ar ? 'المحادثة' : 'chat'}</button>
          <button className={tab === 'settings' ? 'on' : ''} onClick={() => setTab('settings')}>{ar ? 'الإعدادات' : 'settings'}</button>
          <button className={tab === 'skills' ? 'on' : ''} onClick={() => setTab('skills')}>{ar ? 'السكيلز' : 'skills'}</button>
        </div>
      </div>

      <div className="row" style={{ gap: 6, padding: '8px 12px', borderBottom: '1px solid var(--border)', flexWrap: 'wrap' }}>
        {T.MODE_ORDER.map((k) => (
          <button key={k} className={'chip-btn' + (mode === k ? ' on' : '')} onClick={() => pickMode(k)} title={T.MODES[k].hint}>{T.MODES[k].label}</button>
        ))}
        {skills.length > 0 && (
          <select className="select" style={{ width: 'auto' }} value={skill} onChange={(e) => pickSkill(e.target.value)} aria-label={ar ? 'السكيل النشط' : 'active skill'}>
            <option value="">{ar ? 'بدون سكيل' : 'no skill'}</option>
            {skills.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
          </select>
        )}
        <span className="grow" />
        {owner && <span className="chip" title={ar ? 'الشات المسموح' : 'allowed chat'}>{ar ? 'مقفول على: ' : 'locked to: '}{owner}</span>}
      </div>

      {tab === 'chat' && (
        <div className="pane scroll pad" style={{ display: 'grid', gap: 8, alignContent: 'start', minHeight: 0 }}>
          <div className="card" style={{ fontSize: 12.5, color: 'var(--muted)' }}>
            {ar
              ? 'البوت بيشتغل بـ long polling من المتصفح مباشرة، يعني شغال بس طول ما نافذة نوتباد مفتوحة. أول ما تقفل الصفحة أو التاب البوت بيقف فورًا — وده مقصود، مفيش سيرفر ولا IP ثابت.'
              : 'The bot long-polls Telegram straight from this browser, so it only runs while nootbad is open. Close the page and it stops on purpose: no server, no fixed IP.'}
          </div>
          {log.length === 0 ? (
            <div style={{ color: 'var(--muted)', fontSize: 13, textAlign: 'center', padding: 24 }}>
              {ar ? 'مفيش رسايل لسه. شغّل البوت وابعت له رسالة على تليجرام.' : 'no messages yet.'}
            </div>
          ) : (
            log.map((row) => (
              <div key={row.id} className="card" style={{ display: 'grid', gap: 4, borderColor: row.direction === 'out' ? 'rgba(79,140,255,.35)' : 'var(--border)' }}>
                <div className="row" style={{ gap: 6, fontSize: 11, color: 'var(--muted)' }}>
                  <strong style={{ color: row.direction === 'out' ? '#7fb0ff' : 'var(--text)' }}>
                    {row.direction === 'out' ? (ar ? 'رد البوت' : 'bot') : (ar ? 'رسالة واردة' : 'incoming')}
                  </strong>
                  {row.mode && <span className="chip">{(T.MODES[row.mode] || {}).label || row.mode}</span>}
                  <span className="grow" />
                  <span>{String(row.at || '').replace('T', ' ').slice(0, 16)}</span>
                </div>
                <div style={{ whiteSpace: 'pre-wrap', fontSize: 13, lineHeight: 1.6 }}>{row.text}</div>
              </div>
            ))
          )}
          <div ref={logEnd} />
          <div className="row" style={{ gap: 6 }}>
            <button className="btn sm ghost" onClick={clearLog}><TrashIcon size={12} /> {ar ? 'امسح السجل' : 'clear log'}</button>
            <button className="btn sm ghost" onClick={refreshLog}>{ar ? 'حدّث' : 'refresh'}</button>
          </div>

          <div className="card" style={{ display: 'grid', gap: 6 }}>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>{ar ? 'جرّب الرد من غير تليجرام (بيستخدم نفس المفتاح والوضع والسكيل):' : 'try a reply without Telegram:'}</div>
            <div className="row" style={{ gap: 6 }}>
              <input className="input" value={probe.q} onChange={(e) => setProbe((p) => ({ ...p, q: e.target.value }))} placeholder={ar ? 'اكتب سؤال تجربة' : 'test question'} />
              <button className="btn sm" onClick={probeAsk} disabled={probe.busy}>{probe.busy ? '…' : (ar ? 'جرّب' : 'test')}</button>
            </div>
            {probe.a && <div style={{ whiteSpace: 'pre-wrap', fontSize: 13, lineHeight: 1.6 }}>{probe.a}</div>}
          </div>
        </div>
      )}

      {tab === 'settings' && (
        <div className="pane scroll pad" style={{ display: 'grid', gap: 10, alignContent: 'start', minHeight: 0 }}>
          <div className="card" style={{ display: 'grid', gap: 6 }}>
            <strong style={{ fontSize: 13 }}>{ar ? '١. توكن البوت' : '1. bot token'}</strong>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>
              {ar ? 'من @BotFather على تليجرام: /newbot وبعدها بيبعتلك توكن شكله 123456789:AA…' : 'from @BotFather'}
            </div>
            <div className="row" style={{ gap: 6 }}>
              <input className="input" type="password" data-test="tg-token" value={tokenDraft} onChange={(e) => setTokenDraft(e.target.value)} placeholder={token ? T.maskToken(token) : '123456789:AA…'} />
              <button className="btn sm" onClick={saveToken} disabled={!tokenDraft.trim()}>{ar ? 'حفظ' : 'save'}</button>
              {token && <button className="btn sm ghost" onClick={clearToken}><TrashIcon size={12} /></button>}
            </div>
            <div style={{ fontSize: 11.5, color: token ? '#22c55e' : 'var(--muted)' }}>
              {token ? (ar ? 'التوكن محفوظ ' + (vaultUnlocked() ? '(مشفّر في الخزنة)' : '(نص عادي — الخزنة مش موجودة)') : 'token saved') : (ar ? 'مفيش توكن محفوظ' : 'no token yet')}
            </div>
          </div>

          <div className="card" style={{ display: 'grid', gap: 6 }}>
            <strong style={{ fontSize: 13 }}>{ar ? '٢. المزود والمفتاح' : '2. provider and key'}</strong>
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              {PROVIDER_IDS.map((pid) => (
                <button key={pid} className={'chip-btn' + (provider === pid ? ' on' : '')} onClick={() => pickProvider(pid)}>{(byPid(pid) || {}).short || pid}</button>
              ))}
            </div>
            <div className="row" style={{ gap: 6 }}>
              <input className="input" value={model} onChange={(e) => { setModel(e.target.value); stateRef.current.model = e.target.value; setS('tg.model', e.target.value) }} placeholder={providerDef.model} aria-label={ar ? 'الموديل' : 'model'} />
              <button className="btn sm ghost" onClick={() => { const d = providerDef.model; setModel(d); stateRef.current.model = d; setS('tg.model', d) }}>{ar ? 'الافتراضي' : 'default'}</button>
            </div>
            {hasKey && !editingKey ? (
              <div className="row" style={{ gap: 6 }}>
                <span className="chip" style={{ color: '#22c55e', borderColor: 'rgba(34,197,94,.4)' }}><CheckIcon size={11} /> {ar ? 'المفتاح محفوظ في الخزنة' : 'key in vault'} {keyMask}</span>
                <button className="btn sm ghost" onClick={() => setEditingKey(true)}>{ar ? 'تغيير' : 'change'}</button>
                <button className="btn sm ghost" onClick={forgetKey}><TrashIcon size={12} /></button>
              </div>
            ) : (
              <div className="row" style={{ gap: 6 }}>
                <input className="input" type="password" data-test="tg-key" value={keyDraft} onChange={(e) => setKeyDraft(e.target.value)} placeholder={ar ? 'الصق مفتاح الـAPI هنا' : 'paste the API key'} />
                <button className="btn sm" onClick={saveKey} disabled={!keyDraft.trim() || busy}>{ar ? 'حفظ في الخزنة' : 'save'}</button>
              </div>
            )}
            <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
              {ar ? 'المفتاح بيتخزن مشفّر في نفس خزنة المفاتيح بتاعة AI Console (AES-GCM بمفتاحك). لو حابب تستخدم مفتاح من هناك، ' : 'the key is stored encrypted in the same vault. '}
              <button className="btn sm ghost" style={{ padding: '1px 6px' }} onClick={() => openItem('ai', null)}>{ar ? 'افتح AI Console' : 'open AI Console'}</button>
            </div>
          </div>

          <div className="card" style={{ display: 'grid', gap: 6 }}>
            <div className="row" style={{ gap: 6 }}>
              <strong style={{ fontSize: 13 }}>{ar ? '٣. البرومبت الأساسي' : '3. base prompt'}</strong>
              <span className="grow" />
              <button className="btn sm ghost" onClick={() => savePrompt('')}>{ar ? 'رجّع الافتراضي' : 'reset to default'}</button>
            </div>
            <textarea className="textarea" rows={4} value={basePrompt} onChange={(e) => savePrompt(e.target.value)} placeholder={T.DEFAULT_PROMPT} />
            <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
              {ar ? 'الترتيب اللي الموديل بيشوفه: البرومبت الأساسي ← تعليمات الوضع ← تعليمات السكيل.' : 'order: base prompt, then mode, then skill.'}
            </div>
          </div>

          <div className="card" style={{ display: 'grid', gap: 6 }}>
            <strong style={{ fontSize: 13 }}>{ar ? '٤. القفل' : '4. lock'}</strong>
            <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>
              {owner ? (ar ? 'البوت بيرد على الشات ' + owner + ' بس، وأي حد تاني بيترفض.' : 'only chat ' + owner) : (ar ? 'أول شات يبعت للبوت بيبقى صاحبه ويتقفل عليه تلقائيًا.' : 'the first chat becomes the owner.')}
            </div>
            {owner && <button className="btn sm ghost" onClick={() => { setS('tg.owner', ''); setOwner('') }}>{ar ? 'افتح القفل' : 'unlock'}</button>}
          </div>
        </div>
      )}

      {tab === 'skills' && (
        <div className="pane scroll pad" style={{ display: 'grid', gap: 8, alignContent: 'start', minHeight: 0 }}>
          <div className="row" style={{ gap: 6 }}>
            <strong style={{ fontSize: 13 }}>{ar ? 'السكيلز (' + skills.length + ')' : 'skills'}</strong>
            <span className="grow" />
            <button className="btn sm" onClick={() => setAdding(!adding)}><PlusIcon size={12} /> {ar ? 'سكيل جديد' : 'new skill'}</button>
          </div>
          {adding && (
            <div className="card" style={{ display: 'grid', gap: 6 }}>
              <input className="input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder={ar ? 'اسم السكيل' : 'skill name'} />
              <textarea className="textarea" rows={5} value={draft.prompt} onChange={(e) => setDraft({ ...draft, prompt: e.target.value })} placeholder={ar ? 'نص البرومبت بتاع السكيل' : 'skill prompt'} />
              <div className="row" style={{ gap: 6 }}>
                <button className="btn sm primary" onClick={addSkill} disabled={!draft.name.trim() || !draft.prompt.trim()}>{ar ? 'أضف' : 'add'}</button>
                <button className="btn sm ghost" onClick={() => setAdding(false)}>{ar ? 'إلغاء' : 'cancel'}</button>
              </div>
            </div>
          )}
          {skills.map((s) => (
            <div key={s.id} className="card" style={{ display: 'grid', gap: 4, overflow: 'hidden' }}>
              <div className="row" style={{ gap: 6 }}>
                <strong style={{ fontSize: 13 }}>{s.name}</strong>
                {s.builtin ? <span className="chip">{ar ? 'مدمج' : 'built-in'}</span> : null}
                <span className="grow" />
                <button className={'chip-btn' + (skill === s.name ? ' on' : '')} onClick={() => pickSkill(skill === s.name ? '' : s.name)}>
                  {skill === s.name ? (ar ? 'مفعّل' : 'active') : (ar ? 'فعّل' : 'use')}
                </button>
                {!s.builtin && <button className="btn sm ghost" onClick={() => removeSkill(s)}><TrashIcon size={12} /></button>}
              </div>
              <div
                style={{
                  fontSize: 12, color: 'var(--muted)', whiteSpace: 'pre-wrap', lineHeight: 1.55,
                  display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden',
                }}
              >{s.prompt}</div>
            </div>
          ))}
        </div>
      )}

      {note && <div style={{ padding: '6px 12px', fontSize: 12, color: '#fbbf24', borderTop: '1px solid var(--border)' }}>{note}</div>}
    </div>
  )
}
