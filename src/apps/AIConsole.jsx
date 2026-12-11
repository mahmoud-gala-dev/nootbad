import React from 'react'
import { useApp } from '../ctx.jsx'
import { all, run, nowISO } from '../db.js'
import { PROVIDERS, SUGGESTED, LEGACY_MODELS, byPid, pingProvider, listModels, resolvedBase } from '../providers.js'
import { SparkIcon, RefreshIcon, CheckIcon, CloseIcon, TrashIcon, ExternalIcon, ArrowUpIcon, ArrowDownIcon, PlusIcon, ClockIcon, LockGlyph } from '../icons.jsx'
import { vaultExists, vaultUnlocked, createVault, unlockVault, lockVault, encryptText, isEncrypted } from '../vault.js'

const mask = (k) => (!k ? '' : k.length <= 8 ? '••••' + k.slice(-2) : k.slice(0, 4) + '••••••' + k.slice(-4))

function ensureRows() {
  for (const p of PROVIDERS) {
    const stale = (LEGACY_MODELS && LEGACY_MODELS[p.pid]) || []
    for (const old of stale) {
      run('UPDATE providers SET model = ? WHERE pid = ? AND model = ?', [p.model, p.pid, old])
    }
    const found = all('SELECT id FROM providers WHERE pid = ?', [p.pid])
    if (!found.length) {
      run('INSERT INTO providers (pid, api_key, account_id, base_url, model, status, last_test, last_error, latency, answered_model, chain_pos, enabled) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
        [p.pid, '', '', p.base, p.model, 'untested', '', '', 0, '', 50, 0])
    }
  }
}

export default function AIConsole() {
  const { lang } = useApp()
  const ar = lang === 'ar'
  const [rows, setRows] = React.useState([])
  const [active, setActive] = React.useState('')
  const [drafts, setDrafts] = React.useState({})
  const [busy, setBusy] = React.useState({})
  const [msg, setMsg] = React.useState({})
  const [models, setModels] = React.useState({})
  const [chainBusy, setChainBusy] = React.useState(false)
  const [chainLog, setChainLog] = React.useState(null)
  const [showSuggested, setShowSuggested] = React.useState(false)
  const [vOpen, setVOpen] = React.useState(false)
  const [vMode, setVMode] = React.useState('unlock')
  const [vPass, setVPass] = React.useState('')
  const [vPass2, setVPass2] = React.useState('')
  const [vErr, setVErr] = React.useState('')
  const [vTick, setVTick] = React.useState(0)

  const load = () => setRows(all('SELECT * FROM providers'))
  const loadActive = () => {
    const r = all("SELECT value FROM settings WHERE key = 'ai.active'")
    setActive(r.length ? r[0].value : '')
  }
  React.useEffect(() => { ensureRows(); load(); loadActive() }, [])

  const row = (pid) => rows.find((r) => r.pid === pid) || { pid, api_key: '', account_id: '', base_url: '', model: '', status: 'untested', last_test: '', last_error: '', latency: 0, answered_model: '', chain_pos: 50, enabled: 0 }

  const patch = (pid, fields) => {
    const cur = row(pid)
    const keys = Object.keys(fields)
    run('UPDATE providers SET ' + keys.map((k) => k + ' = ?').join(', ') + ' WHERE pid = ?', [...keys.map((k) => fields[k]), pid])
    load()
    return { ...cur, ...fields }
  }

  const setActivePid = (pid) => {
    run("DELETE FROM settings WHERE key = 'ai.active'")
    run("INSERT INTO settings (key, value) VALUES ('ai.active', ?)", [pid])
    if (!row(pid).enabled) patch(pid, { enabled: 1 })
    loadActive()
  }

  const testOne = async (pid) => {
    setBusy((b) => ({ ...b, [pid]: true }))
    setMsg((m) => ({ ...m, [pid]: '' }))
    const r = row(pid)
    const out = await pingProvider(r)
    patch(pid, {
      status: out.ok ? 'working' : 'failed',
      last_test: nowISO(),
      latency: out.ms || 0,
      answered_model: out.model || '',
      last_error: out.ok ? '' : (out.code ? 'HTTP ' + out.code + ' — ' : '') + (out.error || ''),
    })
    setMsg((m) => ({ ...m, [pid]: out }))
    setBusy((b) => ({ ...b, [pid]: false }))
    return out
  }

  const orderedChain = () => {
    const activeRow = active ? row(active) : null
    const rest = rows.filter((r) => r.pid !== active).filter((r) => r.enabled).sort((a, b) => a.chain_pos - b.chain_pos)
    return (activeRow ? [activeRow, ...rest] : rest).filter((r) => r && (r.enabled || r.pid === active))
  }

  const testChain = async () => {
    const list = orderedChain()
    if (!list.length) { setChainLog({ ok: false, attempts: [], error: ar ? 'مفيش مزوّد مفعّل' : 'No provider enabled' }); return }
    setChainBusy(true)
    const attempts = []
    let winner = null
    for (const r of list) {
      const out = await pingProvider(r)
      patch(r.pid, {
        status: out.ok ? 'working' : 'failed',
        last_test: nowISO(), latency: out.ms || 0,
        answered_model: out.model || '',
        last_error: out.ok ? '' : (out.code ? 'HTTP ' + out.code + ' — ' : '') + (out.error || ''),
      })
      attempts.push({ pid: r.pid, name: (byPid(r.pid) || {}).name || r.pid, ok: out.ok, code: out.code, ms: out.ms, model: out.model, error: out.error })
      if (out.ok) { winner = { ...attempts[attempts.length - 1] }; break }
      if (out.code !== 429 && out.code !== 401 && out.code !== 0) continue
    }
    setChainLog({ ok: !!winner, winner, attempts })
    setChainBusy(false)
  }

  const fetchModels = async (pid) => {
    setBusy((b) => ({ ...b, [pid]: true }))
    setMsg((m) => ({ ...m, [pid]: '' }))
    try {
      const list = await listModels(row(pid))
      setModels((m) => ({ ...m, [pid]: list }))
      if (!list.length) setMsg((m) => ({ ...m, [pid]: { ok: false, error: ar ? 'المزوّد رجّع قائمة فاضية' : 'empty model list' } }))
    } catch (e) {
      setMsg((m) => ({ ...m, [pid]: { ok: false, error: (ar ? 'جلب الموديلات فشل: ' : 'models failed: ') + (e.message || '') } }))
    }
    setBusy((b) => ({ ...b, [pid]: false }))
  }

  const move = (pid, dir) => {
    const list = rows.filter((r) => r.enabled && r.pid !== active).sort((a, b) => a.chain_pos - b.chain_pos)
    const i = list.findIndex((r) => r.pid === pid)
    const j = i + dir
    if (i < 0 || j < 0 || j >= list.length) return
    const a = list[i], b = list[j]
    patch(a.pid, { chain_pos: b.chain_pos })
    patch(b.pid, { chain_pos: a.chain_pos })
  }

  const statusBadge = (r) => {
    const map = {
      working: { cls: 'ok', label: ar ? 'شغال' : 'working' },
      failed: { cls: 'bad', label: ar ? 'فشل' : 'failed' },
      untested: { cls: '', label: ar ? 'مش متجرب' : 'untested' },
    }
    const s = map[r.status] || map.untested
    return <span className={'ai-badge ' + s.cls}>{s.label}</span>
  }

  const useSuggested = (s) => {
    patch('custom', { base_url: s.base, model: s.model })
    setMsg((m) => ({ ...m, custom: { ok: true, note: ar ? 'اتملى في "مخصص" — حط المفتاح من الرابط' : 'prefilled in Custom' } }))
    setShowSuggested(false)
  }

  return (
    <div className="pane grow ai-console">
      <div className="pad ai-top">
        <div className="row">
          <span className="icon-glyph g-ai" style={{ width: 34, height: 34, borderRadius: 10 }}><SparkIcon size={17} /></span>
          <div className="grow">
            <div style={{ fontWeight: 700, fontSize: 13.5 }}>{ar ? 'مفاتيح الذكاء الاصطناعي' : 'AI provider keys'}</div>
            <div className="small muted">{ar ? 'المزوّد النشط بيتستخدم الأول، ولو رجّع 429 أو 401 بينتقل للي بعده' : 'Active provider first; falls back on 429/401'}</div>
          </div>
          <button className="btn primary" onClick={testChain} disabled={chainBusy}>
            <RefreshIcon size={14} /> {chainBusy ? (ar ? 'بينتقل بين المزوّدين…' : 'testing chain…') : (ar ? 'اختبر السلسلة' : 'Test chain')}
          </button>
        </div>
        {chainLog && (
          <div className={'ai-chainlog ' + (chainLog.ok ? 'ok' : 'bad')}>
            {chainLog.ok
              ? (ar ? 'اللي رد فعلاً: ' : 'Answered by: ') + (chainLog.winner.name || chainLog.winner.pid) + ' · ' + (chainLog.winner.model || '') + ' · ' + chainLog.winner.ms + 'ms'
              : (ar ? 'كل المزوّدين فشلوا — شوف رسالة كل واحد تحت' : 'all providers failed')}
            {chainLog.attempts.length > 1 && (
              <div className="small muted" style={{ marginTop: 4 }}>
                {ar ? 'المحاولات: ' : 'Attempts: '}{chainLog.attempts.map((a) => a.name + (a.ok ? ' ✓' : ' ✗' + (a.code ? ' ' + a.code : ''))).join('  →  ')}
              </div>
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
          {!vaultExists() && <span className="small muted">{ar ? 'من غير خزنة، المفاتيح بتتخزن نص صريح.' : 'Without a vault keys are stored as plain text.'}</span>}
        </div>
        <div className="small muted ai-privacy">
          {ar ? 'المفاتيح بتتحفظ على جهازك بس (في قاعدة البيانات المحلية)، ومش مشفرة. مش بتطلع من المتصفح إلا في الطلب اللي بيروح للمزوّد نفسه.'
            : 'Keys are stored only on this device, unencrypted. They leave the browser only in the request to that provider.'}
        </div>
      </div>

      <div className="grow scroll pad">
        {PROVIDERS.map((def) => {
          const r = row(def.pid)
          const draft = drafts[def.pid] !== undefined ? drafts[def.pid] : ''
          const isActive = active === def.pid
          const m = msg[def.pid]
          return (
            <div className={'ai-card' + (isActive ? ' active' : '')} key={def.pid}>
              <div className="ai-head">
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="row" style={{ gap: 7 }}>
                    <b>{def.name}</b>
                    {statusBadge(r)}
                    {isActive && <span className="ai-badge active">{ar ? 'نشط' : 'active'}</span>}
                    {!!r.enabled && !isActive && <span className="ai-badge">{ar ? 'في الاحتياط' : 'fallback'}</span>}
                  </div>
                  <div className="small muted">{def.note}</div>
                  {def.tip && <div className="small muted ai-tip">{def.tip}</div>}
                </div>
                <div className="row" style={{ gap: 6 }}>
                  {def.keys && <a className="btn sm" href={def.keys} target="_blank" rel="noreferrer"><ExternalIcon size={12} /> {ar ? 'إنشاء مفتاح' : 'Get key'}</a>}
                  <button className="btn sm" onClick={() => setActivePid(def.pid)} disabled={isActive} title={ar ? 'خليه المزوّد النشط' : 'Make active'}>
                    {isActive ? (ar ? 'نشط' : 'Active') : (ar ? 'تفعيل' : 'Activate')}
                  </button>
                  <button className="btn sm" onClick={() => testOne(def.pid)} disabled={!!busy[def.pid]}>
                    {busy[def.pid] ? '…' : (ar ? 'اختبار' : 'Test')}
                  </button>
                </div>
              </div>

              <div className="ai-grid">
                <label className="ai-field">
                  <span>{ar ? 'المفتاح' : 'API key'}</span>
                  {r.api_key ? (
                    <div className="row" style={{ gap: 6 }}>
                      <code className="ai-mask" dir="ltr">{isEncrypted(r.api_key) ? (ar ? '🔒 مشفر' : '🔒 encrypted') : mask(r.api_key)}</code>
                      <button className="iconbtn" title={ar ? 'مسح المفتاح' : 'delete key'} onClick={() => { patch(def.pid, { api_key: '', status: 'untested' }); setMsg((x) => ({ ...x, [def.pid]: '' })) }}><TrashIcon size={13} /></button>
                    </div>
                  ) : (
                    <div className="row" style={{ gap: 6 }}>
                      <input className="input" type="password" dir="ltr" placeholder={def.needsKey ? 'sk-…' : (ar ? 'مش مطلوب' : 'not needed')} value={draft}
                        onChange={(e) => setDrafts((d) => ({ ...d, [def.pid]: e.target.value }))} />
                      <button className="btn sm" disabled={!draft.trim()} onClick={async () => {
                        const stored = await encryptText(draft.trim())
                        patch(def.pid, { api_key: stored, status: 'untested' })
                        setDrafts((d) => ({ ...d, [def.pid]: '' }))
                      }}>{ar ? 'حفظ' : 'Save'}</button>
                    </div>
                  )}
                </label>

                {def.needsAccount && (
                  <label className="ai-field">
                    <span>Account ID</span>
                    <input className="input" dir="ltr" placeholder="a1b2c3…" value={r.account_id || ''}
                      onChange={(e) => patch(def.pid, { account_id: e.target.value })} />
                  </label>
                )}

                <label className="ai-field">
                  <span>{ar ? 'الموديل' : 'Model'}</span>
                  <div className="row" style={{ gap: 6 }}>
                    <input className="input" dir="ltr" aria-label={ar ? 'الموديل' : 'model'} value={r.model || ''} onChange={(e) => patch(def.pid, { model: e.target.value })} list={'models-' + def.pid} />
                    <datalist id={'models-' + def.pid}>{(models[def.pid] || []).map((x) => <option key={x} value={x} />)}</datalist>
                    <button className="iconbtn" title={ar ? 'جلب الموديلات' : 'fetch models'} onClick={() => fetchModels(def.pid)} disabled={!!busy[def.pid]}><RefreshIcon size={13} /></button>
                  </div>
                  {models[def.pid] && models[def.pid].length > 0 && <span className="small muted">{models[def.pid].length} {ar ? 'موديل متاح' : 'models'}</span>}
                </label>

                <label className="ai-field wide">
                  <span>Base URL</span>
                  <input className="input" dir="ltr" aria-label={ar ? 'الرابط الأساسي' : 'base url'} value={r.base_url || def.base || ''}
                    onChange={(e) => patch(def.pid, { base_url: e.target.value })} />
                  {def.needsAccount && <span className="small muted" dir="ltr">{resolvedBase(r) || def.base}</span>}
                </label>
              </div>

              <div className="ai-foot">
                <span className="small muted">
                  {r.last_test ? <><ClockIcon size={12} /> {new Date(r.last_test).toLocaleString(ar ? 'ar-EG' : 'en-GB')}</> : (ar ? 'لسه ما اتجربش' : 'never tested')}
                  {r.status === 'working' && r.answered_model ? ' · ' + r.answered_model : ''}
                </span>
                <span className="grow" />
                {!!r.enabled && !isActive && (
                  <>
                    <button className="iconbtn" title={ar ? 'قدّم في الاحتياط' : 'move up'} onClick={() => move(def.pid, -1)}><ArrowUpIcon size={13} /></button>
                    <button className="iconbtn" title={ar ? 'أخّر في الاحتياط' : 'move down'} onClick={() => move(def.pid, 1)}><ArrowDownIcon size={13} /></button>
                  </>
                )}
                <label className="small" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input type="checkbox" aria-label={ar ? 'مزوّد مفعّل' : 'provider enabled'} checked={!!r.enabled} onChange={(e) => patch(def.pid, { enabled: e.target.checked ? 1 : 0 })} />
                  {ar ? 'في سلسلة الاحتياط' : 'in fallback chain'}
                </label>
              </div>

              {m && (
                <div className={'ai-result ' + (m.ok ? 'ok' : 'bad')}>
                  {m.ok
                    ? <><CheckIcon size={13} /> {(ar ? 'نجح' : 'ok')}{m.ms ? ' · ' + m.ms + 'ms' : ''}{m.model ? ' · ' + m.model : ''}{m.note ? ' · ' + m.note : ''}</>
                    : <><CloseIcon size={13} /> {(m.code ? 'HTTP ' + m.code + ' · ' : '')}{m.error || (ar ? 'فشل' : 'failed')}</>}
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
