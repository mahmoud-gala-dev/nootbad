import React from 'react'
import { useApp } from '../ctx.jsx'
import { all, run, one, nowISO } from '../db.js'
import { PROVIDERS, SUGGESTED, byPid, pingProvider, listModels, resolvedBase } from '../providers.js'
import { SparkIcon, RefreshIcon, CheckIcon, CloseIcon, TrashIcon, ExternalIcon, PlusIcon, ClockIcon, LockGlyph, PenIcon } from '../icons.jsx'
import { vaultExists, vaultUnlocked, createVault, unlockVault, lockVault, encryptText, decryptText, isEncrypted } from '../vault.js'
import { maskKey, keyLabel, groupKeys, summarize, storageCheck, describeTest } from '../aikeys.js'

const getSetting = (key) => {
  try {
    const r = one('SELECT value FROM settings WHERE key = ?', [key])
    return r ? r.value : ''
  } catch (e) {
    return ''
  }
}

const putSetting = (key, value) => {
  try {
    if (value === null || value === undefined || value === '') run('DELETE FROM settings WHERE key = ?', [key])
    else run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, String(value)])
  } catch (e) {}
}

const defOf = (pid) => byPid(pid) || { pid, name: pid, base: '', model: '', keys: '' }

export default function AIConsole() {
  const { lang } = useApp()
  const ar = lang === 'ar'

  const [keys, setKeys] = React.useState([])
  const [activePid, setActivePid] = React.useState('')
  const [activeByPid, setActiveByPid] = React.useState({})
  const [masks, setMasks] = React.useState({})
  const [addFor, setAddFor] = React.useState('')
  const [draft, setDraft] = React.useState({ label: '', value: '', model: '', account: '', base: '' })
  const [editing, setEditing] = React.useState(0)
  const [editDraft, setEditDraft] = React.useState({ label: '', model: '', account: '', base: '' })
  const [busy, setBusy] = React.useState({})
  const [result, setResult] = React.useState({})
  const [models, setModels] = React.useState({})
  const [msg, setMsg] = React.useState('')
  const [allLog, setAllLog] = React.useState(null)
  const [showSuggested, setShowSuggested] = React.useState(false)
  const [vOpen, setVOpen] = React.useState(false)
  const [vMode, setVMode] = React.useState('unlock')
  const [vPass, setVPass] = React.useState('')
  const [vPass2, setVPass2] = React.useState('')
  const [vErr, setVErr] = React.useState('')
  const [vTick, setVTick] = React.useState(0)

  const reload = React.useCallback(() => {
    let rows = []
    try { rows = all('SELECT * FROM ai_keys ORDER BY id') } catch (e) { rows = [] }
    setKeys(rows)
    setActivePid(getSetting('ai.active'))
    const map = {}
    for (const k of rows) {
      const v = getSetting('ai.key.' + k.pid)
      if (v) map[k.pid] = v
    }
    setActiveByPid(map)
  }, [])

  React.useEffect(() => { reload() }, [reload, vTick])

  // the stored value is only ever shown masked, and only while the vault is open
  React.useEffect(() => {
    let alive = true
    ;(async () => {
      const next = {}
      for (const k of keys) {
        const raw = String(k.api_key || '')
        if (!raw) { next[k.id] = ar ? 'مش مطلوب' : 'not needed'; continue }
        if (!isEncrypted(raw)) { next[k.id] = maskKey(raw); continue }
        try {
          const plain = await decryptText(raw)
          next[k.id] = maskKey(plain)
        } catch (e) {
          next[k.id] = ar ? '🔒 مقفول' : '🔒 locked'
        }
      }
      if (alive) setMasks(next)
    })()
    return () => { alive = false }
  }, [keys, vTick, ar])

  const groups = React.useMemo(() => groupKeys(keys, { activeByPid }), [keys, activeByPid])
  const stats = React.useMemo(() => summarize(keys), [keys])
  const vaultReady = vaultUnlocked()

  const keysOf = (pid) => groups.find((g) => g.pid === pid) || { pid, keys: [], activeId: 0 }

  const startAdd = (pid) => {
    const def = defOf(pid)
    setEditing(0)
    setAddFor(addFor === pid ? '' : pid)
    setDraft({ label: '', value: '', model: def.model || '', account: '', base: def.base || '' })
    setMsg('')
  }

  const addKey = async (pid) => {
    const value = String(draft.value || '').trim()
    const def = defOf(pid)
    const check = storageCheck({ vaultExists: vaultExists(), vaultUnlocked: vaultUnlocked() })
    if (!check.ok) {
      setMsg(ar ? 'الخزنة مقفولة — افتحها الأول عشان المفتاح يتخزن مشفّر مش نص صريح.' : 'The vault is locked — unlock it first so the key is stored encrypted, not in the clear.')
      setVMode('unlock')
      setVOpen(true)
      return
    }
    if (def.needsKey && !value) {
      setMsg(ar ? 'اكتب المفتاح الأول' : 'type the key first')
      return
    }
    const base = String(draft.base || '').trim() || def.base || ''
    if (def.custom && !base) {
      setMsg(ar ? 'المزوّد المخصص محتاج Base URL' : 'a custom provider needs a base URL')
      return
    }
    const stored = value ? await encryptText(value) : ''
    const label = String(draft.label || '').trim()
    try {
      run('INSERT INTO ai_keys (pid, label, api_key, account_id, base_url, model, status, last_test, last_error, latency, answered_model, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
        [pid, label, stored, String(draft.account || '').trim(), base, String(draft.model || '').trim() || def.model || '', 'untested', '', '', 0, '', nowISO()])
      const row = one('SELECT id FROM ai_keys ORDER BY id DESC LIMIT 1')
      const id = row ? row.id : 0
      if (id && !getSetting('ai.key.' + pid)) putSetting('ai.key.' + pid, String(id))
      if (id && !getSetting('ai.active')) putSetting('ai.active', pid)
      setMsg(ar ? 'اتضاف المفتاح' + (check.encrypted ? ' (مشفّر)' : ' — من غير تشفير، مفيش خزنة') : 'key added')
      setDraft({ label: '', value: '', model: def.model || '', account: '', base: def.base || '' })
      setAddFor('')
      reload()
    } catch (e) {
      setMsg((ar ? 'الحفظ فشل: ' : 'save failed: ') + String(e.message || e))
    }
  }

  const deleteKey = (key) => {
    if (!confirm(ar ? 'تمسح المفتاح ده؟' : 'Delete this key?')) return
    try { run('DELETE FROM ai_keys WHERE id = ?', [key.id]) } catch (e) {}
    const left = keys.filter((k) => k.pid === key.pid && k.id !== key.id)
    if (String(activeByPid[key.pid] || '') === String(key.id)) putSetting('ai.key.' + key.pid, left.length ? String(left[0].id) : '')
    if (!left.length && activePid === key.pid) putSetting('ai.active', '')
    setResult((r) => { const n = { ...r }; delete n[key.id]; return n })
    reload()
  }

  const useKey = (key) => {
    putSetting('ai.key.' + key.pid, String(key.id))
    putSetting('ai.active', key.pid)
    setMsg((ar ? 'المفتاح ده بقى النشط لـ ' : 'active key for ') + defOf(key.pid).name)
    reload()
  }

  const useProvider = (pid) => {
    const g = keysOf(pid)
    if (!g.keys.length) { startAdd(pid); return }
    putSetting('ai.active', pid)
    if (!getSetting('ai.key.' + pid)) putSetting('ai.key.' + pid, String(g.keys[0].id))
    setMsg((ar ? 'المزوّد النشط: ' : 'active provider: ') + defOf(pid).name)
    reload()
  }

  const startEdit = (key) => {
    setAddFor('')
    setEditing(key.id)
    setEditDraft({ label: key.label || '', model: key.model || '', account: key.account_id || '', base: key.base_url || '' })
  }

  const saveEdit = (key) => {
    try {
      run('UPDATE ai_keys SET label = ?, model = ?, account_id = ?, base_url = ? WHERE id = ?',
        [String(editDraft.label || '').trim(), String(editDraft.model || '').trim(), String(editDraft.account || '').trim(), String(editDraft.base || '').trim(), key.id])
    } catch (e) {}
    setEditing(0)
    reload()
  }

  const testKey = async (key) => {
    setBusy((b) => ({ ...b, [key.id]: true }))
    setResult((r) => ({ ...r, [key.id]: null }))
    let out
    try {
      const plain = isEncrypted(key.api_key) ? await decryptText(key.api_key) : key.api_key
      out = await pingProvider({ ...key, api_key: plain })
    } catch (e) {
      out = { ok: false, code: 'locked', error: ar ? 'الخزنة مقفولة — افتحها عشان نختبر المفتاح' : 'vault locked — unlock it to test' }
    }
    try {
      run('UPDATE ai_keys SET status = ?, last_test = ?, latency = ?, answered_model = ?, last_error = ? WHERE id = ?',
        [out.ok ? 'working' : 'failed', nowISO(), out.ms || 0, out.model || '', out.ok ? '' : ((out.code ? 'HTTP ' + out.code + ' — ' : '') + (out.error || '')), key.id])
    } catch (e) {}
    setResult((r) => ({ ...r, [key.id]: out }))
    setBusy((b) => ({ ...b, [key.id]: false }))
    reload()
    return out
  }

  const testAll = async () => {
    if (!keys.length) { setAllLog({ ok: false, total: 0, passed: 0, failed: 0 }); return }
    setBusy((b) => ({ ...b, all: true }))
    setAllLog(null)
    const log = { total: keys.length, passed: 0, failed: 0, done: 0 }
    for (const key of keys) {
      const out = await testKey(key)
      if (out && out.ok) log.passed++
      else log.failed++
      log.done++
      setAllLog({ ...log })
    }
    setBusy((b) => ({ ...b, all: false }))
    setAllLog({ ...log, ok: log.passed > 0 })
  }

  const fetchModels = async (key) => {
    setBusy((b) => ({ ...b, [key.id]: true }))
    try {
      const plain = isEncrypted(key.api_key) ? await decryptText(key.api_key) : key.api_key
      const list = await listModels({ ...key, api_key: plain })
      setModels((m) => ({ ...m, [key.id]: list }))
      if (!list.length) setMsg(ar ? 'المزوّد رجّع قائمة فاضية' : 'the provider returned an empty list')
    } catch (e) {
      setMsg((ar ? 'جلب الموديلات فشل: ' : 'models failed: ') + String(e.message || e))
    }
    setBusy((b) => ({ ...b, [key.id]: false }))
  }

  const statusBadge = (key) => {
    const map = {
      working: { cls: 'ok', label: ar ? 'شغال' : 'working' },
      failed: { cls: 'bad', label: ar ? 'فشل' : 'failed' },
      untested: { cls: '', label: ar ? 'مش متجرب' : 'untested' },
    }
    const s = map[key.status] || map.untested
    return <span className={'ai-badge ' + s.cls}>{s.label}</span>
  }

  const useSuggested = (s) => {
    setAddFor('custom')
    setDraft({ label: s.name, value: '', model: s.model, account: '', base: s.base })
    setMsg(ar ? 'اتملى في "مخصص" — حط المفتاح من الرابط' : 'prefilled in Custom — paste the key from the link')
    setShowSuggested(false)
  }

  return (
    <div className="pane grow ai-console">
      <div className="pad ai-top">
        <div className="row" style={{ gap: 8 }}>
          <span className="icon-glyph g-ai" style={{ width: 34, height: 34, borderRadius: 10 }}><SparkIcon size={17} /></span>
          <div className="grow">
            <div style={{ fontWeight: 700, fontSize: 13.5 }}>{ar ? 'مفاتيح الذكاء الاصطناعي' : 'AI provider keys'}</div>
            <div className="small muted" data-test="ai-summary">
              {stats.total
                ? (ar
                  ? stats.total + ' مفتاح في ' + stats.providers + ' مزوّد · ' + stats.working + ' شغال · ' + stats.failed + ' فشل · ' + stats.untested + ' مش متجرب'
                  : stats.total + ' keys across ' + stats.providers + ' providers · ' + stats.working + ' working · ' + stats.failed + ' failed · ' + stats.untested + ' untested')
                : (ar ? 'مفيش أي مفتاح لسه — ضيف واحد من تحت' : 'no keys yet — add one below')}
            </div>
          </div>
          <button className="btn primary" data-test="ai-test-all" onClick={testAll} disabled={!!busy.all || !keys.length}>
            <RefreshIcon size={14} /> {busy.all ? (ar ? 'بيختبر ' + ((allLog && allLog.done) || 0) + ' من ' + keys.length : 'testing…') : (ar ? 'اختبر كل المفاتيح' : 'Test all keys')}
          </button>
        </div>

        {!!allLog && (
          <div className={'ai-chainlog ' + (allLog.ok ? 'ok' : 'bad')} data-test="ai-test-all-log">
            {allLog.total === 0
              ? (ar ? 'مفيش مفاتيح تختبر' : 'nothing to test')
              : (ar
                ? allLog.passed + ' نجحوا · ' + allLog.failed + ' فشلوا من ' + allLog.total
                : allLog.passed + ' passed · ' + allLog.failed + ' failed of ' + allLog.total)}
            {!!activePid && !!stats.total && (
              <span className="small muted"> · {ar ? 'النشط: ' : 'active: '}{defOf(activePid).name}</span>
            )}
          </div>
        )}

        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <span className={'ai-badge ' + (vaultUnlocked() ? 'ok' : '')} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <LockGlyph size={12} /> {vaultUnlocked() ? (ar ? 'الخزنة مفتوحة' : 'vault unlocked') : vaultExists() ? (ar ? 'الخزنة مقفولة' : 'vault locked') : (ar ? 'مفيش خزنة' : 'no vault')}
          </span>
          {vaultUnlocked() ? (
            <button className="btn sm" onClick={() => { lockVault(); setVTick(vTick + 1) }}>{ar ? 'اقفل الخزنة' : 'Lock vault'}</button>
          ) : (
            <button className="btn sm primary" onClick={() => { setVMode(vaultExists() ? 'unlock' : 'create'); setVOpen(true); setVPass(''); setVPass2(''); setVErr('') }}>
              {vaultExists() ? (ar ? 'افتح الخزنة' : 'Unlock vault') : (ar ? 'اعمل خزنة مشفرة' : 'Create encrypted vault')}
            </button>
          )}
          {!vaultExists() && <span className="small muted">{ar ? 'من غير خزنة المفاتيح بتتخزن نص صريح — الخزنة بتشفّرها.' : 'without a vault keys are stored as plain text — the vault encrypts them.'}</span>}
          {vaultExists() && !vaultUnlocked() && <span className="small muted">{ar ? 'لازم تفتح الخزنة قبل إضافة أو اختبار مفتاح.' : 'unlock the vault before adding or testing a key.'}</span>}
        </div>

        {!!msg && <div className="small" style={{ color: 'var(--accent)' }} data-test="ai-msg">{msg}</div>}

        {!stats.total && (
          <div className="ai-empty" data-test="ai-empty">
            <b>{ar ? 'مفيش مفتاح واحد لسه' : 'not a single key yet'}</b>
            <div className="small muted">
              {ar
                ? 'مفتاح واحد مجاني بيشغّل كل حاجة: المترجم، تصحيح النص، ومحوّل الصوت إلى نص. Groq بيدي Whisper large-v3 وموديلات نص كمان، ومن غير كارت.'
                : 'One free key turns everything on: the translator, text fixes and audio transcription. Groq serves Whisper large-v3 and text models, with no card.'}
            </div>
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              <a className="btn sm primary" href="https://console.groq.com/keys" target="_blank" rel="noreferrer"><ExternalIcon size={12} /> Groq — console.groq.com/keys</a>
              <a className="btn sm" href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer"><ExternalIcon size={12} /> Gemini — aistudio.google.com/apikey</a>
              <button className="btn sm" onClick={() => startAdd('groq')}><PlusIcon size={12} /> {ar ? 'ضيف مفتاح Groq' : 'Add a Groq key'}</button>
            </div>
          </div>
        )}
      </div>

      <div className="grow scroll pad">
        {PROVIDERS.map((def) => {
          const g = keysOf(def.pid)
          const isGlobal = activePid === def.pid
          return (
            <div className={'ai-card' + (isGlobal ? ' active' : '')} key={def.pid} data-test={'ai-provider-' + def.pid}>
              <div className="ai-head">
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="row" style={{ gap: 7, flexWrap: 'wrap' }}>
                    <b>{def.name}</b>
                    <span className="ai-badge">{g.keys.length} {ar ? 'مفتاح' : 'keys'}</span>
                    {isGlobal && <span className="ai-badge active">{ar ? 'المزوّد النشط' : 'active provider'}</span>}
                  </div>
                  <div className="small muted">{def.note}</div>
                </div>
                <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                  {def.keys && <a className="btn sm" href={def.keys} target="_blank" rel="noreferrer"><ExternalIcon size={12} /> {ar ? 'إنشاء مفتاح' : 'Get key'}</a>}
                  <button className="btn sm" onClick={() => useProvider(def.pid)} disabled={isGlobal} title={ar ? 'خلي المزوّد ده النشط' : 'make this the active provider'}>
                    {isGlobal ? (ar ? 'نشط' : 'active') : (ar ? 'خليه النشط' : 'use provider')}
                  </button>
                  <button className="btn sm primary" data-test={'ai-add-' + def.pid} onClick={() => startAdd(def.pid)}>
                    <PlusIcon size={12} /> {ar ? 'ضيف مفتاح' : 'add key'}
                  </button>
                </div>
              </div>

              {g.keys.length > 0 && (
                <div className="ai-keylist">
                  {g.keys.map((key) => {
                    const isKeyActive = Number(g.activeId) === Number(key.id)
                    const out = result[key.id]
                    return (
                      <div className={'ai-keyrow' + (isKeyActive ? ' on' : '')} key={key.id} data-test={'ai-key-' + key.id}>
                        <div className="ai-keyrow-main">
                          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                            <b className="small" data-test={'ai-key-label-' + key.id}>{keyLabel(key, lang)}</b>
                            {statusBadge(key)}
                            {isKeyActive && <span className="ai-badge active">{ar ? 'النشط هنا' : 'active here'}</span>}
                          </div>
                          <code className="ai-mask" dir="ltr" data-test={'ai-key-mask-' + key.id}>{masks[key.id] || (isEncrypted(key.api_key) ? '••••' : '—')}</code>
                          <div className="small muted">
                            {key.model ? key.model + ' · ' : ''}
                            {key.last_test
                              ? (ar ? 'آخر اختبار: ' : 'tested: ') + new Date(key.last_test).toLocaleString(ar ? 'ar-EG' : 'en-GB') + (key.status === 'working' && key.answered_model ? ' · ' + key.answered_model : '')
                              : (ar ? 'لسه ما اتجربش' : 'never tested')}
                            {key.created_at ? ' · ' + (ar ? 'اتضاف ' : 'added ') + new Date(key.created_at).toLocaleDateString(ar ? 'ar-EG' : 'en-GB') : ''}
                          </div>
                          {!!key.last_error && <div className="small" style={{ color: '#fca5a5' }}>{key.last_error}</div>}
                        </div>
                        <div className="ai-keyrow-actions">
                          <button className="btn sm" data-test={'ai-test-' + key.id} onClick={() => testKey(key)} disabled={!!busy[key.id]}>
                            {busy[key.id] ? '…' : (ar ? 'اختبار' : 'test')}
                          </button>
                          <button className="btn sm" data-test={'ai-use-' + key.id} onClick={() => useKey(key)} disabled={isKeyActive && isGlobal}>
                            {ar ? 'استخدمه' : 'use'}
                          </button>
                          <button className="iconbtn" title={ar ? 'تعديل' : 'edit'} data-test={'ai-edit-' + key.id} onClick={() => startEdit(key)}><PenIcon size={13} /></button>
                          <button className="iconbtn" title={ar ? 'حذف' : 'delete'} data-test={'ai-del-' + key.id} onClick={() => deleteKey(key)}><TrashIcon size={13} /></button>
                        </div>

                        {editing === key.id && (
                          <div className="ai-keyrow-edit">
                            <label className="ai-field">
                              <span>{ar ? 'الاسم' : 'label'}</span>
                              <input className="input" value={editDraft.label} onChange={(e) => setEditDraft({ ...editDraft, label: e.target.value })} placeholder={ar ? 'مفتاح أساسي' : 'primary'} />
                            </label>
                            <label className="ai-field">
                              <span>{ar ? 'الموديل' : 'model'}</span>
                              <input className="input" dir="ltr" value={editDraft.model} onChange={(e) => setEditDraft({ ...editDraft, model: e.target.value })} />
                            </label>
                            {def.needsAccount && (
                              <label className="ai-field">
                                <span>Account ID</span>
                                <input className="input" dir="ltr" value={editDraft.account} onChange={(e) => setEditDraft({ ...editDraft, account: e.target.value })} />
                              </label>
                            )}
                            <label className="ai-field wide">
                              <span>Base URL</span>
                              <input className="input" dir="ltr" value={editDraft.base} onChange={(e) => setEditDraft({ ...editDraft, base: e.target.value })} />
                            </label>
                            <div className="row" style={{ gap: 6 }}>
                              <button className="btn sm primary" onClick={() => saveEdit(key)}><CheckIcon size={12} /> {ar ? 'حفظ' : 'save'}</button>
                              <button className="btn sm ghost" onClick={() => setEditing(0)}>{ar ? 'إلغاء' : 'cancel'}</button>
                              <span className="grow" />
                              <button className="btn sm ghost" onClick={() => fetchModels(key)} disabled={!!busy[key.id]}><RefreshIcon size={12} /> {ar ? 'جلب الموديلات' : 'models'}</button>
                            </div>
                            {models[key.id] && models[key.id].length > 0 && (
                              <div className="small muted" style={{ maxHeight: 70, overflow: 'auto' }} dir="ltr">{models[key.id].slice(0, 40).join(' · ')}</div>
                            )}
                          </div>
                        )}

                        {out && (
                          <div className={'ai-result ' + (out.ok ? 'ok' : 'bad')} data-test={'ai-result-' + key.id}>
                            {out.ok ? <CheckIcon size={13} /> : <CloseIcon size={13} />} {describeTest(out, lang)}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}

              {addFor === def.pid && (
                <div className="ai-keyrow-edit" data-test={'ai-form-' + def.pid}>
                  <label className="ai-field">
                    <span>{ar ? 'اسم المفتاح (اختياري)' : 'key label (optional)'}</span>
                    <input className="input" data-test={'ai-label-' + def.pid} value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} placeholder={ar ? 'مفتاح أساسي' : 'primary'} />
                  </label>
                  <label className="ai-field wide">
                    <span>{ar ? 'المفتاح' : 'key'}</span>
                    <input className="input" type="password" dir="ltr" data-test={'ai-value-' + def.pid} value={draft.value} onChange={(e) => setDraft({ ...draft, value: e.target.value })} placeholder={def.needsKey ? 'gsk_…' : (ar ? 'مش مطلوب' : 'not needed')} />
                  </label>
                  <label className="ai-field">
                    <span>{ar ? 'الموديل' : 'model'}</span>
                    <input className="input" dir="ltr" data-test={'ai-model-' + def.pid} value={draft.model} onChange={(e) => setDraft({ ...draft, model: e.target.value })} />
                  </label>
                  {def.needsAccount && (
                    <label className="ai-field">
                      <span>Account ID</span>
                      <input className="input" dir="ltr" value={draft.account} onChange={(e) => setDraft({ ...draft, account: e.target.value })} />
                    </label>
                  )}
                  {def.custom && (
                    <label className="ai-field wide">
                      <span>Base URL</span>
                      <input className="input" dir="ltr" value={draft.base} onChange={(e) => setDraft({ ...draft, base: e.target.value })} />
                    </label>
                  )}
                  <div className="row" style={{ gap: 6 }}>
                    <button className="btn sm primary" data-test={'ai-save-' + def.pid} onClick={() => addKey(def.pid)}><CheckIcon size={12} /> {ar ? 'احفظ المفتاح' : 'save key'}</button>
                    <button className="btn sm ghost" onClick={() => { setAddFor(''); setMsg('') }}>{ar ? 'إلغاء' : 'cancel'}</button>
                    {def.keys && <a className="small" href={def.keys} target="_blank" rel="noreferrer">{ar ? 'من فين المفتاح؟' : 'where is the key?'}</a>}
                    <span className="grow" />
                    {def.needsAccount && resolvedBase({ ...def, base_url: draft.base, account_id: draft.account }) && (
                      <span className="small muted" dir="ltr">{resolvedBase({ pid: def.pid, base_url: draft.base, account_id: draft.account })}</span>
                    )}
                  </div>
                </div>
              )}
            </div>
          )
        })}

        {vOpen && (
          <div className="snap-view" style={{ position: 'absolute', inset: 'auto 12px 12px 12px', maxHeight: '70%' }}>
            <div className="row">
              <b className="grow">{vMode === 'create' ? (ar ? 'خزنة جديدة' : 'New vault') : (ar ? 'افتح الخزنة' : 'Unlock vault')}</b>
              <button className="iconbtn" onClick={() => setVOpen(false)}><CloseIcon size={14} /></button>
            </div>
            <div className="small muted">{ar ? 'التشفير AES-GCM بمفتاح مشتق من كلمة السر (PBKDF2). كلمة السر مش بتتخزن، ولو نسيتها المفاتيح المشفرة مش هتتفتح.' : 'AES-GCM with a PBKDF2-derived key. The passphrase is not stored.'}</div>
            <input className="input" type="password" placeholder={ar ? 'كلمة السر' : 'passphrase'} value={vPass} onChange={(e) => setVPass(e.target.value)} />
            {vMode === 'create' && <input className="input" type="password" placeholder={ar ? 'تأكيد كلمة السر' : 'confirm'} value={vPass2} onChange={(e) => setVPass2(e.target.value)} />}
            {vErr && <div className="err small">{vErr}</div>}
            <div className="row">
              <button className="btn primary" onClick={async () => {
                setVErr('')
                try {
                  if (vMode === 'create') {
                    if (vPass !== vPass2) { setVErr(ar ? 'كلمتين السر مش زي بعض' : 'passphrases differ'); return }
                    await createVault(vPass)
                  } else {
                    const ok = await unlockVault(vPass)
                    if (!ok) { setVErr(ar ? 'كلمة السر غلط' : 'wrong passphrase'); return }
                  }
                  setVOpen(false); setVPass(''); setVPass2(''); setVTick(vTick + 1)
                } catch (e) { setVErr(e.message || 'error') }
              }}>{vMode === 'create' ? (ar ? 'إنشاء' : 'Create') : (ar ? 'فتح' : 'Unlock')}</button>
            </div>
          </div>
        )}

        <div className="ai-suggest">
          <button className="btn sm" onClick={() => setShowSuggested(!showSuggested)}>
            <PlusIcon size={13} /> {ar ? 'منصات تانية بتدي مفاتيح مجانية' : 'More platforms with free keys'}
          </button>
          {showSuggested && (
            <div className="ai-sug-list">
              {SUGGESTED.map((s) => (
                <div className="ai-sug" key={s.name}>
                  <div className="grow">
                    <b>{s.name}</b>
                    <div className="small muted">{s.note} · <span dir="ltr">{s.base}</span></div>
                  </div>
                  <a className="btn sm" href={s.keys} target="_blank" rel="noreferrer"><ExternalIcon size={12} /> {ar ? 'مفتاح' : 'Key'}</a>
                  <button className="btn sm" onClick={() => useSuggested(s)}>{ar ? 'استخدمه' : 'Use'}</button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
