import React from 'react'
import { useApp } from '../ctx.jsx'
import { useContextMenu } from '../ctxmenu.jsx'
import { all, run, nowISO } from '../db.js'
import { LinkIcon, PlusIcon, TrashIcon, ExternalIcon, SearchIcon, TagIcon, FilmIcon, CopyIcon, CloseIcon, DownloadIcon, PlayIcon } from '../icons.jsx'
import { deleteRow } from '../undoBus.js'

const parseTags = (s) => s.split(',').map((x) => x.trim()).filter(Boolean)

const CATS = [
  ['برمجة', /code|coding|javascript|python|react|node|api|github|programming|developer|css|html|sql|tailwind|برمج|كود/i],
  ['ذكاء اصطناعي', /ai\b|llm|gpt|neural|machine learning|deep learning|prompt|ذكاء/i],
  ['تصميم', /design|figma|ui\b|ux\b|typography|color|تصميم/i],
  ['تعليم', /course|tutorial|learn|lesson|درس|كورس|شرح|تعلم/i],
  ['أعمال', /business|marketing|seo|sales|startup|freelanc|تسويق|أعمال/i],
  ['ترفيه', /music|movie|funny|game|comedy|ترفيه|أغاني|فيلم/i],
]

function detectPlatform(url) {
  const u = url.toLowerCase()
  if (/youtube\.com|youtu\.be/.test(u)) return /shorts/.test(u) ? 'short' : 'youtube'
  if (/facebook\.com|fb\.watch/.test(u)) return /reel/.test(u) ? 'reel' : 'facebook'
  if (/instagram\.com/.test(u)) return 'instagram'
  if (/tiktok\.com/.test(u)) return 'tiktok'
  if (/vimeo\.com/.test(u)) return 'vimeo'
  if (/twitter\.com|x\.com/.test(u)) return 'x'
  if (/github\.com/.test(u)) return 'github'
  if (/t\.me|telegram/.test(u)) return 'telegram'
  return 'web'
}

function categorize(title, url, platform) {
  const hay = (title || '') + ' ' + (url || '')
  for (const [name, re] of CATS) if (re.test(hay)) return name
  if (platform === 'github') return 'برمجة'
  if (['youtube', 'short', 'reel', 'tiktok'].includes(platform)) return 'ترفيه'
  return 'عام'
}

function youtubeId(url) {
  const m = url.match(/(?:v=|\/embed\/|youtu\.be\/|\/shorts\/|\/live\/)([A-Za-z0-9_-]{6,})/)
  return m ? m[1] : null
}

async function fetchMeta(url) {
  const platform = detectPlatform(url)
  const meta = { platform, title: '', author: '', thumb: '', description: '' }
  try {
    const r = await fetch('https://noembed.com/embed?url=' + encodeURIComponent(url), { mode: 'cors' })
    if (r.ok) {
      const j = await r.json()
      if (!j.error) { meta.title = j.title || ''; meta.author = j.author_name || ''; meta.thumb = j.thumbnail_url || '' }
    }
  } catch (e) {}
  if (!meta.title && (platform === 'youtube' || platform === 'short')) {
    try {
      const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(url), { mode: 'cors' })
      if (r.ok) { const j = await r.json(); meta.title = j.title || ''; meta.author = j.author_name || ''; meta.thumb = j.thumbnail_url || '' }
    } catch (e) {}
    const id = youtubeId(url)
    if (!meta.thumb && id) meta.thumb = 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg'
  }
  if (!meta.title && ['facebook', 'reel', 'instagram', 'tiktok'].includes(platform)) {
    try {
      const r = await fetch('https://api.microlink.io/?meta=true&url=' + encodeURIComponent(url), { mode: 'cors' })
      if (r.ok) {
        const j = await r.json()
        const d = j && j.data
        if (d) {
          meta.title = d.title || ''
          meta.description = d.description || ''
          meta.thumb = (d.image && d.image.url) || ''
          meta.author = (d.publisher && d.publisher) || d.author || ''
        }
      }
    } catch (e) {}
  }
  if (!meta.title) {
    try { const u = new URL(url); meta.title = u.hostname.replace(/^www\./, '') + u.pathname } catch (e) { meta.title = url }
  }
  return meta
}

async function fetchSnapshot(url) {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), 9000)
  try {
    const r = await fetch('https://r.jina.ai/' + url, { signal: ctrl.signal })
    if (!r.ok) return ''
    const text = await r.text()
    return text.replace(/^Title:.*$/m, '').trim().slice(0, 20000)
  } catch (e) {
    return ''
  } finally {
    clearTimeout(t)
  }
}

export default function LinkSaver() {
  const { t, pending, clearPending, lang } = useApp()
  const [url, setUrl] = React.useState('')
  const [note, setNote] = React.useState('')
  const [tags, setTags] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const [msg, setMsg] = React.useState('')
  const [items, setItems] = React.useState([])
  const [q, setQ] = React.useState('')
  const [cat, setCat] = React.useState('')
  const [copied, setCopied] = React.useState(null)
  const { open: openMenu } = useContextMenu()
  const [highlight, setHighlight] = React.useState(null)
  const [viewing, setViewing] = React.useState(null)
  const [markers, setMarkers] = React.useState([])
  const [markerFor, setMarkerFor] = React.useState(null)
  const [mkLabel, setMkLabel] = React.useState('')
  const [mkTime, setMkTime] = React.useState('')

  const load = () => {
    setItems(all('SELECT * FROM links ORDER BY id DESC'))
    setMarkers(all('SELECT * FROM markers ORDER BY link_id, t_seconds'))
  }
  React.useEffect(() => { load() }, [])
  React.useEffect(() => {
    if (pending && pending.appId === 'links' && pending.item && pending.item.kind === 'link') {
      setHighlight(pending.item.id)
      setTimeout(() => setHighlight(null), 3000)
      clearPending()
    }
  }, [pending])

  const save = async () => {
    const clean = url.trim()
    if (!clean) return
    let target = clean
    if (!/^https?:\/\//i.test(target)) target = 'https://' + target
    setBusy(true)
    setMsg('')
    try {
      const meta = await fetchMeta(target)
      const category = categorize(meta.title, target, meta.platform)
      setMsg(lang === 'ar' ? 'بنجيب نسخة نصية…' : 'Saving page snapshot…')
      const snapshot = await fetchSnapshot(target)
      run('INSERT INTO links (url, platform, title, author, thumb, description, note, tags, category, snapshot, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
        [target, meta.platform, meta.title, meta.author, meta.thumb, meta.description, note, tags, category, snapshot, nowISO()])
      setUrl(''); setNote(''); setTags('')
      setMsg(snapshot ? (lang === 'ar' ? 'اتحفظ + نسخة نصية' : 'Saved with snapshot') : (lang === 'ar' ? 'اتحفظ (مفيش نسخة نصية)' : 'Saved (no snapshot)'))
      setTimeout(() => setMsg(''), 3000)
      load()
    } catch (e) {
      setMsg(lang === 'ar' ? 'حصل خطأ' : 'Something failed')
    } finally {
      setBusy(false)
    }
  }

  const remove = (item) => {
    if (!confirm(t('confirmDelete'))) return
    deleteRow('links', item, { refresh: load })
    load()
  }

  const copy = async (item) => {
    try { await navigator.clipboard.writeText(item.url); setCopied(item.id); setTimeout(() => setCopied(null), 1400) } catch (e) {}
  }

  const markersOf = (id) => markers.filter((m) => m.link_id === id)

  const parseTime = (v) => {
    const t = String(v || '').trim()
    if (!t) return null
    if (t.includes(':')) {
      const parts = t.split(':').map((x) => parseInt(x, 10) || 0)
      return parts.reduce((acc, x) => acc * 60 + x, 0)
    }
    const n = parseInt(t, 10)
    return isNaN(n) ? null : n
  }

  const jumpUrl = (it, secs) => it.url + (it.url.includes('?') ? '&' : '?') + 't=' + secs

  const addMarker = () => {
    const secs = parseTime(mkTime)
    if (!markerFor || secs === null) return
    run('INSERT INTO markers (link_id, label, t_seconds, created_at) VALUES (?,?,?,?)',
      [markerFor.id, mkLabel.trim() || (lang === 'ar' ? 'علامة' : 'mark'), secs, nowISO()])
    setMkLabel(''); setMkTime('')
    load()
  }

  const delMarker = (m) => { run('DELETE FROM markers WHERE id = ?', [m.id]); load() }

  const cats = [...new Set(items.map((i) => i.category || 'عام'))]
  const filtered = items.filter((it) => {
    const okQ = !q || (it.title + ' ' + it.url + ' ' + it.tags + ' ' + it.note + ' ' + (it.category || '')).toLowerCase().includes(q.toLowerCase())
    const okCat = !cat || (it.category || 'عام') === cat
    return okQ && okCat
  })

  return (
    <div className="pane grow">
      <div className="pad scroll" style={{ borderBottom: '1px solid var(--border)', maxHeight: '46%' }}>
        <div className="form-card">
          <div className="row">
            <span className="icon-glyph g-link" style={{ width: 34, height: 34, borderRadius: 10 }}><LinkIcon size={17} /></span>
            <div className="grow">
              <div style={{ fontWeight: 700, fontSize: 13.5 }}>{t('addLink')}</div>
              <div className="small muted">YouTube · Facebook Reels · Instagram · TikTok · أي رابط</div>
            </div>
            {msg && <span className="ok-msg">{msg}</span>}
          </div>
          <div className="row">
            <input className="input grow" placeholder={t('url')} value={url}
              onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') save() }} />
            <button className="btn primary" onClick={save} disabled={busy || !url.trim()}>
              <PlusIcon size={14} /> {busy ? t('fetching') : t('saveItem')}
            </button>
          </div>
          <div className="form-grid">
            <input className="input" placeholder={t('note')} value={note} onChange={(e) => setNote(e.target.value)} />
            <input className="input" placeholder={t('tags')} value={tags} onChange={(e) => setTags(e.target.value)} />
          </div>
        </div>
      </div>

      <div className="pad" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <div className="grow" style={{ position: 'relative', minWidth: 160 }}>
          <span style={{ position: 'absolute', insetInlineStart: 9, top: 9, color: 'var(--muted)' }}><SearchIcon size={15} /></span>
          <input className="input" style={{ paddingInlineStart: 30 }} placeholder={t('search')} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <button className="chip" style={{ border: 0, cursor: 'pointer', opacity: cat === '' ? 1 : .6 }} onClick={() => setCat('')}>{t('all')}</button>
        {cats.map((c) => (
          <button key={c} className="chip tag" style={{ border: 0, cursor: 'pointer', opacity: cat === c ? 1 : .6 }}
            onClick={() => setCat(cat === c ? '' : c)}>{c}</button>
        ))}
        <span className="small muted">{items.length} {t('items')}</span>
      </div>

      <div className="grow scroll pad" style={{ paddingTop: 0 }}>
        {filtered.length === 0 ? (
          <div className="empty"><FilmIcon size={30} /><span>{t('noLinks')}</span></div>
        ) : (
          <div className="link-grid">
            {filtered.map((it) => (
              <div className="link-card" key={it.id} style={highlight === it.id ? { outline: '2px solid var(--accent)' } : undefined}
                onContextMenu={(e) => openMenu(e, [
                  { label: lang === 'ar' ? 'فتح الرابط' : 'Open link', onClick: () => window.open(it.url, '_blank', 'noreferrer') },
                  { label: lang === 'ar' ? 'نسخ الرابط' : 'Copy URL', onClick: () => copy(it) },
                  { label: lang === 'ar' ? 'نسخ العنوان' : 'Copy title', onClick: async () => { try { await navigator.clipboard.writeText(it.title || '') } catch (err) {} } },
                  { sep: true },
                  { label: lang === 'ar' ? 'حذف' : 'Delete', danger: true, onClick: () => remove(it) },
                ])}>
                <a className="thumb" href={it.url} target="_blank" rel="noreferrer"
                  style={it.thumb ? { backgroundImage: 'url("' + it.thumb + '")' } : { display: 'grid', placeItems: 'center' }}>
                  <span className="pf">{it.platform}</span>
                  {!it.thumb && <LinkIcon size={22} />}
                </a>
                <div className="body">
                  <div className="row" style={{ gap: 5 }}>
                    <span className="cat-chip">{it.category || 'عام'}</span>
                    {it.snapshot ? <span className="chip" style={{ fontSize: 10, padding: '2px 6px' }}>{lang === 'ar' ? 'نسخة نصية' : 'snapshot'}</span> : null}
                  </div>
                  <div className="ttl">{it.title || it.url}</div>
                  {it.author && <div className="au">{it.author}</div>}
                  {it.note && <div className="small">{it.note}</div>}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                    {parseTags(it.tags).map((tg) => <span key={tg} className="chip tag"><TagIcon size={10} /> {tg}</span>)}
                  </div>
                  <div className="acts">
                    <a className="btn sm" href={it.url} target="_blank" rel="noreferrer"><ExternalIcon size={13} /> {t('open')}</a>
                    {(it.platform === 'youtube' || it.platform === 'short') && (
                      <button className="btn sm" onClick={() => { setMarkerFor(it); setMkLabel(''); setMkTime('') }}>
                        {lang === 'ar' ? 'علامات' : 'Markers'}{markersOf(it.id).length ? ' (' + markersOf(it.id).length + ')' : ''}
                      </button>
                    )}
                    {it.snapshot ? <button className="btn sm" onClick={() => setViewing(it)}>{lang === 'ar' ? 'النسخة' : 'Snapshot'}</button> : null}
                    <button className="iconbtn" title={t('copy')} onClick={() => copy(it)}>
                      {copied === it.id ? <span style={{ fontSize: 10 }}>✓</span> : <CopyIcon size={13} />}
                    </button>
                    <button className="iconbtn" title={t('delete')} onClick={() => remove(it)}><TrashIcon size={13} /></button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {markerFor && (
        <div className="snap-view">
          <div className="row">
            <b className="grow">{lang === 'ar' ? 'علامات الفيديو' : 'Video markers'} · {markerFor.title}</b>
            <button className="iconbtn" onClick={() => setMarkerFor(null)}><CloseIcon size={14} /></button>
          </div>
          <div className="row" style={{ gap: 6 }}>
            <input className="input" style={{ maxWidth: 160 }} placeholder={lang === 'ar' ? 'الوقت 1:23' : 'time 1:23'} dir="ltr" value={mkTime} onChange={(e) => setMkTime(e.target.value)} />
            <input className="input grow" placeholder={lang === 'ar' ? 'اسم العلامة' : 'label'} value={mkLabel} onChange={(e) => setMkLabel(e.target.value)} />
            <button className="btn sm primary" onClick={addMarker} disabled={parseTime(mkTime) === null}><PlusIcon size={13} /> {lang === 'ar' ? 'إضافة' : 'Add'}</button>
          </div>
          <div className="grow" style={{ overflow: 'auto', minHeight: 60 }}>
            {markersOf(markerFor.id).length === 0 && <div className="small muted" style={{ padding: '8px 0' }}>{lang === 'ar' ? 'مفيش علامات لسه. اكتب الوقت والاسم واضغط إضافة.' : 'No markers yet.'}</div>}
            {markersOf(markerFor.id).map((m) => (
              <div className="mk-row" key={m.id}>
                <span className="mk-time" dir="ltr">{Math.floor(m.t_seconds / 60)}:{String(m.t_seconds % 60).padStart(2, '0')}</span>
                <span className="grow" style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.label}</span>
                <a className="btn sm" href={jumpUrl(markerFor, m.t_seconds)} target="_blank" rel="noreferrer"><PlayIcon size={12} /> {lang === 'ar' ? 'افتح عند' : 'Open at'}</a>
                <button className="iconbtn" onClick={() => delMarker(m)}><TrashIcon size={13} /></button>
              </div>
            ))}
          </div>
        </div>
      )}

      {viewing && (
        <div className="snap-view">
          <div className="row">
            <b className="grow">{viewing.title}</b>
            <button className="iconbtn" onClick={() => setViewing(null)}><CloseIcon size={14} /></button>
          </div>
          <div className="small muted">{viewing.url}</div>
          <div className="snap-text">{viewing.snapshot}</div>
          <div className="row">
            <button className="btn sm" onClick={() => { navigator.clipboard.writeText(viewing.snapshot || '') }}><CopyIcon size={13} /> {t('copy')}</button>
            <button className="btn sm" onClick={() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([viewing.snapshot], { type: 'text/plain' })); a.download = 'snapshot.txt'; a.click() }}><DownloadIcon size={13} /> {t('download')}</button>
          </div>
        </div>
      )}
    </div>
  )
}
