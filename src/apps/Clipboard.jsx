import React from 'react'
import { useApp } from '../ctx.jsx'
import { all, run, nowISO } from '../db.js'
import { normalizeClip, shouldStore, filterClips, preview, counts, pruneIds, kindOf, CLIP_LIMIT } from '../clipboard.js'
import { CopyIcon, TrashIcon, PinIcon, CheckIcon, SearchIcon, PlusIcon } from '../icons.jsx'
import { fmtShort } from '../fmt.js'
import { deleteRow } from '../undoBus.js'

const KINDS = [['all', 'الكل', 'All'], ['text', 'نص', 'Text'], ['url', 'روابط', 'Links'], ['code', 'كود', 'Code']]

export default function Clipboard() {
  const { lang } = useApp()
  const ar = lang === 'ar'
  const [rows, setRows] = React.useState([])
  const [q, setQ] = React.useState('')
  const [kind, setKind] = React.useState('all')
  const [pinnedOnly, setPinnedOnly] = React.useState(false)
  const [msg, setMsg] = React.useState('')
  const [copied, setCopied] = React.useState(0)

  const load = React.useCallback(() => {
    const list = all('SELECT * FROM clipboard_items ORDER BY pinned DESC, id DESC')
    setRows(list)
    const gone = pruneIds(list, CLIP_LIMIT)
    if (gone.length) {
      for (const id of gone) run('DELETE FROM clipboard_items WHERE id = ?', [id])
      setRows(all('SELECT * FROM clipboard_items ORDER BY pinned DESC, id DESC'))
    }
  }, [])
  React.useEffect(() => { load() }, [load])

  const flash = (m) => { setMsg(m); setTimeout(() => setMsg(''), 2200) }

  const store = (raw) => {
    const text = normalizeClip(raw)
    if (!text) { flash(ar ? 'مفيش نص في الحافظة' : 'nothing to save'); return }
    if (!shouldStore(rows, text)) { flash(ar ? 'النص ده موجود فوق بالفعل' : 'already at the top'); return }
    run('INSERT INTO clipboard_items (kind, text, pinned, uses, created_at) VALUES (?,?,?,?,?)', [kindOf(text), text, 0, 0, nowISO()])
    load()
    flash(ar ? 'اتسجل' : 'saved')
  }

  const capture = async () => {
    try {
      const text = await navigator.clipboard.readText()
      store(text)
    } catch (e) {
      flash(ar ? 'المتصفح مش سامح بالقراءة — الصق في الخانة اللي تحت' : 'clipboard read was blocked — paste below instead')
    }
  }

  const onPaste = (e) => {
    const text = e.clipboardData && e.clipboardData.getData('text')
    if (text) { e.preventDefault(); store(text) }
  }

  const copy = async (row) => {
    try {
      await navigator.clipboard.writeText(row.text)
      run('UPDATE clipboard_items SET uses = uses + 1 WHERE id = ?', [row.id])
      setCopied(row.id); setTimeout(() => setCopied(0), 1300)
      load()
    } catch (e) { flash(ar ? 'النسخ فشل' : 'copy failed') }
  }

  const togglePin = (row) => { run('UPDATE clipboard_items SET pinned = ? WHERE id = ?', [row.pinned ? 0 : 1, row.id]); load() }
  const remove = (row) => { deleteRow('clipboard_items', row, { refresh: load }) }
  const clearAll = () => {
    if (!confirm(ar ? 'هيتمسح كل سجل الحافظة ما عدا المثبّت. متأكد؟' : 'Clear clipboard history except pinned items?')) return
    run('DELETE FROM clipboard_items WHERE pinned = 0')
    load()
  }

  const shown = filterClips(rows, { query: q, kind, pinnedOnly })
  const c = counts(rows)

  return (
    <div className="pane grow scroll pad" style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <button className="btn primary sm" data-test="clip-capture" onClick={capture}><PlusIcon size={12} /> {ar ? 'التقط اللي في الحافظة' : 'capture clipboard'}</button>
        <input className="input grow" onPaste={onPaste} data-test="clip-paste" placeholder={ar ? 'أو الصق هنا (Ctrl+V) وبيسجل لوحده' : 'or paste here (Ctrl+V)'} aria-label={ar ? 'الصق هنا' : 'paste here'} style={{ minWidth: 160 }} />
        <div style={{ position: 'relative', width: 190 }}>
          <span style={{ position: 'absolute', insetInlineStart: 10, top: 9, color: 'var(--muted)' }}><SearchIcon size={15} /></span>
          <input className="input" style={{ paddingInlineStart: 30 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder={ar ? 'ابحث في اللي اتنسخ' : 'search history'} aria-label={ar ? 'بحث' : 'search'} />
        </div>
        <button className="btn sm ghost" onClick={clearAll}>{ar ? 'امسح السجل' : 'clear history'}</button>
      </div>

      <div className="row" style={{ gap: 5, flexWrap: 'wrap' }}>
        {KINDS.map(([k, a, e]) => (
          <button key={k} className={'chip' + (kind === k ? '' : ' tag')} style={{ border: 0, cursor: 'pointer', opacity: kind === k ? 1 : .65 }} onClick={() => setKind(k)}>
            {ar ? a : e} {k === 'all' ? c.all : k === 'url' ? c.url : k === 'code' ? c.code : ''}
          </button>
        ))}
        <button className={'chip' + (pinnedOnly ? '' : ' tag')} style={{ border: 0, cursor: 'pointer' }} onClick={() => setPinnedOnly(!pinnedOnly)}>
          <PinIcon size={11} /> {ar ? 'المثبّت' : 'pinned'} {c.pinned}
        </button>
        <span className="grow" />
        {msg && <span className="small muted" data-test="clip-msg">{msg}</span>}
      </div>

      {!rows.length && <div className="empty"><CopyIcon size={26} /><span>{ar ? 'لسه مفيش حاجة في السجل' : 'History is empty'}</span><span className="small">{ar ? 'دوس "التقط" أو الصق أي حاجة، وهتلاقيها هنا بعدين.' : 'Capture or paste anything and find it later.'}</span></div>}
      {rows.length > 0 && !shown.length && <div className="empty"><SearchIcon size={22} /><span>{ar ? 'مفيش نتائج' : 'No matches'}</span></div>}

      <div style={{ display: 'grid', gap: 6 }}>
        {shown.map((row) => (
          <div key={row.id} className="card" style={{ display: 'grid', gap: 4, padding: '8px 10px' }}>
            <div className="row" style={{ gap: 6 }}>
              <span className="chip tag" style={{ fontSize: 10.5 }}>{row.kind}</span>
              <span className="grow mono" dir="auto" style={{ fontSize: 12.5, wordBreak: 'break-word' }}>{preview(row.text, 180)}</span>
              <button className="iconbtn" onClick={() => copy(row)} title={ar ? 'انسخ' : 'copy'} aria-label={ar ? 'انسخ' : 'copy'}>{copied === row.id ? <CheckIcon size={13} /> : <CopyIcon size={13} />}</button>
              <button className="iconbtn" onClick={() => togglePin(row)} title={ar ? 'ثبّت' : 'pin'} aria-label={ar ? 'ثبّت' : 'pin'} style={{ opacity: row.pinned ? 1 : .5 }}><PinIcon size={13} /></button>
              <button className="iconbtn" onClick={() => remove(row)} title={ar ? 'احذف' : 'delete'} aria-label={ar ? 'احذف' : 'delete'}><TrashIcon size={13} /></button>
            </div>
            <div className="row" style={{ gap: 8 }}>
              <span className="small muted">{fmtShort(row.created_at)}</span>
              {row.uses > 0 && <span className="small muted">· {row.uses} {ar ? 'استخدام' : 'uses'}</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
