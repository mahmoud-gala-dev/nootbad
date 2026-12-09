import React from 'react'
import { useApp } from '../ctx.jsx'
import { all, run, nowISO } from '../db.js'
import { LinkIcon, PlusIcon, TrashIcon, ExternalIcon, SearchIcon, TagIcon, FilmIcon, CopyIcon } from '../icons.jsx'

const parseTags = (s) => s.split(',').map((x) => x.trim()).filter(Boolean)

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

function youtubeId(url) {
  const m = url.match(/(?:v=|\/embed\/|youtu\.be\/|\/shorts\/|\/live\/)([A-Za-z0-9_-]{6,})/)
  return m ? m[1] : null
}

async function fetchMeta(url) {
  const platform = detectPlatform(url)
  const meta = { platform, title: '', author: '', thumb: '', description: '' }
  // 1) noembed (CORS friendly, covers YouTube, Vimeo, some others)
  try {
    const r = await fetch('https://noembed.com/embed?url=' + encodeURIComponent(url), { mode: 'cors' })
    if (r.ok) {
      const j = await r.json()
      if (!j.error) {
        meta.title = j.title || ''
        meta.author = j.author_name || ''
        meta.thumb = j.thumbnail_url || ''
      }
    }
  } catch (e) {}
  // 2) YouTube oEmbed direct
  if (!meta.title && (platform === 'youtube' || platform === 'short')) {
    try {
      const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(url), { mode: 'cors' })
      if (r.ok) {
        const j = await r.json()
        meta.title = j.title || ''
        meta.author = j.author_name || ''
        meta.thumb = j.thumbnail_url || ''
      }
    } catch (e) {}
    const id = youtubeId(url)
    if (!meta.thumb && id) meta.thumb = 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg'
  }
  // 3) microlink for platforms without oEmbed (Facebook reels, Instagram, TikTok)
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
    try {
      const u = new URL(url)
      meta.title = u.hostname.replace(/^www\./, '') + u.pathname
    } catch (e) {
      meta.title = url
    }
  }
  return meta
}

export default function LinkSaver() {
  const { t, pending, clearPending } = useApp()
  const [url, setUrl] = React.useState('')
  const [note, setNote] = React.useState('')
  const [tags, setTags] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const [msg, setMsg] = React.useState('')
  const [items, setItems] = React.useState([])
  const [q, setQ] = React.useState('')
  const [copied, setCopied] = React.useState(null)
  const [highlight, setHighlight] = React.useState(null)

  const load = () => setItems(all('SELECT * FROM links ORDER BY id DESC'))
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
      run('INSERT INTO links (url, platform, title, author, thumb, description, note, tags, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
        [target, meta.platform, meta.title, meta.author, meta.thumb, meta.description, note, tags, nowISO()])
      setUrl(''); setNote(''); setTags('')
      setMsg(t('linkAdded'))
      setTimeout(() => setMsg(''), 2000)
      load()
    } catch (e) {
      setMsg(t('permissionDenied'))
    } finally {
      setBusy(false)
    }
  }

  const remove = (item) => {
    if (!confirm(t('confirmDelete'))) return
    run('DELETE FROM links WHERE id = ?', [item.id])
    load()
  }

  const copy = async (item) => {
    try {
      await navigator.clipboard.writeText(item.url)
      setCopied(item.id)
      setTimeout(() => setCopied(null), 1400)
    } catch (e) {}
  }

  const filtered = items.filter((it) => !q || (it.title + ' ' + it.url + ' ' + it.tags + ' ' + it.note).toLowerCase().includes(q.toLowerCase()))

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

      <div className="pad" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <div className="grow" style={{ position: 'relative' }}>
          <span style={{ position: 'absolute', insetInlineStart: 9, top: 9, color: 'var(--muted)' }}><SearchIcon size={15} /></span>
          <input className="input" style={{ paddingInlineStart: 30 }} placeholder={t('search')} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <span className="small muted">{items.length} {t('items')}</span>
      </div>

      <div className="grow scroll pad" style={{ paddingTop: 0 }}>
        {filtered.length === 0 ? (
          <div className="empty"><FilmIcon size={30} /><span>{t('noLinks')}</span></div>
        ) : (
          <div className="link-grid">
            {filtered.map((it) => (
              <div className="link-card" key={it.id} style={highlight === it.id ? { outline: '2px solid var(--accent)' } : undefined}>
                <a className="thumb" href={it.url} target="_blank" rel="noreferrer"
                  style={it.thumb ? { backgroundImage: 'url("' + it.thumb + '")' } : { display: 'grid', placeItems: 'center' }}>
                  <span className="pf">{it.platform}</span>
                  {!it.thumb && <LinkIcon size={22} />}
                </a>
                <div className="body">
                  <div className="ttl">{it.title || it.url}</div>
                  {it.author && <div className="au">{it.author}</div>}
                  {it.note && <div className="small">{it.note}</div>}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                    {parseTags(it.tags).map((tg) => <span key={tg} className="chip tag"><TagIcon size={10} /> {tg}</span>)}
                  </div>
                  <div className="acts">
                    <a className="btn sm" href={it.url} target="_blank" rel="noreferrer"><ExternalIcon size={13} /> {t('open')}</a>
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
    </div>
  )
}
