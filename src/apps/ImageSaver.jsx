import React from 'react'
import { useApp } from '../ctx.jsx'
import { useContextMenu } from '../ctxmenu.jsx'
import { all, run, idbGet, idbSet, idbDel, nowISO } from '../db.js'
import { ImageIcon, UploadIcon, TrashIcon, DownloadIcon, PlusIcon, TagIcon, CloseIcon, SearchIcon, PenIcon } from '../icons.jsx'
import Annotator from '../annotate.jsx'
import { ocrImage } from '../ocr.js'
import { formatBytes } from '../recorder.js'
import { fmtDate } from '../fmt.js'

const parseTags = (s) => s.split(',').map((x) => x.trim()).filter(Boolean)

export default function ImageSaver() {
  const { t, lang, pending, clearPending } = useApp()
  const [items, setItems] = React.useState([])
  const [urls, setUrls] = React.useState({})
  const [over, setOver] = React.useState(false)
  const [q, setQ] = React.useState('')
  const [editing, setEditing] = React.useState(null)
  const [draft, setDraft] = React.useState({ note: '', tags: '' })
  const [annotating, setAnnotating] = React.useState(null)
  const [ocrBusy, setOcrBusy] = React.useState(null)
  const [ocrPct, setOcrPct] = React.useState(0)
  const [ocrMsg, setOcrMsg] = React.useState('')

  const runOcr = async (item) => {
    setOcrBusy(item.id)
    setOcrPct(0)
    setOcrMsg(lang === 'ar' ? 'بنجهز محرك القراءة (أول مرة بينزّل من النت)…' : 'loading OCR engine…')
    try {
      const blob = await idbGet('blobs', item.blob_key)
      if (!blob) throw new Error(lang === 'ar' ? 'الملف مش موجود' : 'blob missing')
      const text = await ocrImage(blob, (p, st) => {
        setOcrPct(Math.round((p || 0) * 100))
        setOcrMsg((lang === 'ar' ? 'بيقرأ الصورة… ' : 'reading… ') + (st || ''))
      })
      run('UPDATE media SET ocr = ? WHERE id = ?', [text, item.id])
      setOcrMsg(text ? (lang === 'ar' ? 'اتقرأ النص وحفظناه — بقى قابل للبحث' : 'text saved, now searchable') : (lang === 'ar' ? 'مفيش نص واضح في الصورة' : 'no clear text found'))
      load()
    } catch (e) {
      setOcrMsg((lang === 'ar' ? 'القراءة فشلت: ' : 'OCR failed: ') + (e.message || '') + (lang === 'ar' ? ' — محتاج نت أول مرة' : ''))
    } finally {
      setOcrBusy(null)
    }
  }
  const fileRef = React.useRef(null)
  const camRef = React.useRef(null)
  const { open: openMenu } = useContextMenu()

  const load = React.useCallback(async () => {
    const rows = all("SELECT * FROM media WHERE kind = 'image' ORDER BY id DESC")
    setItems(rows)
    const map = {}
    for (const r of rows) {
      const blob = await idbGet('blobs', r.blob_key)
      if (blob) map[r.id] = URL.createObjectURL(blob)
    }
    setUrls(map)
  }, [])

  React.useEffect(() => { load() }, [load])

  const addFiles = async (files) => {
    const list = [...files].filter((f) => f.type.startsWith('image/'))
    if (!list.length) return
    let firstId = null
    for (const f of list) {
      const key = 'media-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
      await idbSet('blobs', key, f)
      run('INSERT INTO media (kind, name, note, tags, mime, blob_key, size, duration, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
        ['image', f.name.replace(/\.[^.]+$/, ''), '', '', f.type, key, f.size, null, nowISO()])
      if (!firstId) {
        const row = all("SELECT * FROM media WHERE kind = 'image' ORDER BY id DESC LIMIT 1")[0]
        firstId = row && row.id
      }
    }
    await load()
    if (firstId) {
      const row = all('SELECT * FROM media WHERE id = ?', [firstId])[0]
      if (row) openEdit(row)
    }
  }

  React.useEffect(() => {
    if (pending && pending.appId === 'images' && pending.item && pending.item.kind === 'image') {
      const row = all('SELECT * FROM media WHERE id = ?', [pending.item.id])[0]
      if (row) openEdit(row)
      clearPending()
    }
  }, [pending])

  const openEdit = (item) => {
    setEditing(item)
    setDraft({ note: item.note, tags: item.tags })
  }

  const saveEdit = () => {
    if (!editing) return
    run('UPDATE media SET note = ?, tags = ?, name = ? WHERE id = ?', [draft.note, draft.tags, editing.name || '', editing.id])
    setEditing(null)
    load()
  }

  const remove = async (item) => {
    if (!confirm(t('confirmDelete'))) return
    await idbDel('blobs', item.blob_key)
    run('DELETE FROM media WHERE id = ?', [item.id])
    if (editing && editing.id === item.id) setEditing(null)
    load()
  }

  const download = async (item) => {
    const blob = await idbGet('blobs', item.blob_key)
    if (!blob) return
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = (item.name || 'image') + (blob.type === 'image/png' ? '.png' : '.jpg')
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 4000)
  }

  const onPaste = (e) => {
    const files = [...(e.clipboardData ? e.clipboardData.files : [])]
    if (files.length) addFiles(files)
  }

  const filtered = items.filter((it) => !q || (it.note + ' ' + it.tags + ' ' + it.name).toLowerCase().includes(q.toLowerCase()))

  return (
    <div className="pane grow" onPaste={onPaste} tabIndex={0} style={{ outline: 'none', position: 'relative' }}>
      <div className="pad" style={{ display: 'flex', gap: 8, alignItems: 'center', borderBottom: '1px solid var(--border)' }}>
        <div className="grow" style={{ position: 'relative' }}>
          <span style={{ position: 'absolute', insetInlineStart: 9, top: 9, color: 'var(--muted)' }}><SearchIcon size={15} /></span>
          <input className="input" style={{ paddingInlineStart: 30 }} placeholder={t('search')} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <button className="btn primary sm" onClick={() => fileRef.current && fileRef.current.click()}>
          <PlusIcon size={14} /> {t('addImages')}
        </button>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => addFiles(e.target.files)} />
        <button className="btn sm" onClick={() => camRef.current && camRef.current.click()} title={lang === 'ar' ? 'صورة من الكاميرا' : 'Camera'}>
          <ImageIcon size={14} /> {lang === 'ar' ? 'كاميرا' : 'Camera'}
        </button>
        <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => addFiles(e.target.files)} />
      </div>

      {ocrMsg && <div className="small" style={{ padding: '0 14px 6px', color: 'var(--accent)' }}>{ocrMsg}{ocrBusy ? ' · ' + ocrPct + '%' : ''}</div>}
      <div className="grow scroll pad">
        <div
          className={'dropzone' + (over ? ' over' : '')}
          onClick={() => fileRef.current && fileRef.current.click()}
          onDragOver={(e) => { e.preventDefault(); setOver(true) }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); addFiles(e.dataTransfer.files) }}
          style={{ marginBottom: 14 }}
        >
          <UploadIcon size={22} />
          <div>{t('dropImages')}</div>
          <div className="small">{t('pasteImage')}</div>
        </div>

        {filtered.length === 0 ? (
          <div className="empty"><ImageIcon size={30} /><span>{t('noImages')}</span></div>
        ) : (
          <div className="img-grid">
            {filtered.map((it) => (
              <div className="img-card" key={it.id} onClick={() => openEdit(it)}
                onContextMenu={(e) => openMenu(e, [
                  { label: lang === 'ar' ? 'فتح / تعليق' : 'Open / annotate', onClick: () => openEdit(it) },
                  { label: lang === 'ar' ? 'نسخ الصورة' : 'Copy image', onClick: async () => {
                    try {
                      const blob = await idbGet('blobs', it.blob_key)
                      if (blob && navigator.clipboard && window.ClipboardItem) await navigator.clipboard.write([new window.ClipboardItem({ [blob.type || 'image/png']: blob })])
                    } catch (err) {}
                  } },
                  { label: lang === 'ar' ? 'استخراج النص (OCR)' : 'Extract text (OCR)', onClick: () => runOcr(it) },
                  { sep: true },
                  { label: lang === 'ar' ? 'حذف' : 'Delete', danger: true, onClick: () => remove(it) },
                ])}>
                {urls[it.id] ? <img src={urls[it.id]} alt={it.name} /> : <div className="empty small">…</div>}
                <div className="tools" onClick={(e) => e.stopPropagation()}>
                  <button className="iconbtn" title={lang === 'ar' ? 'تعليق على الصورة' : 'Annotate'} onClick={() => setAnnotating(it)}><PenIcon size={13} /></button>
                  <button className="iconbtn" title={lang === 'ar' ? 'استخراج النص من الصورة' : 'Extract text (OCR)'} onClick={() => runOcr(it)} disabled={ocrBusy === it.id}>
                    {ocrBusy === it.id ? <span style={{ fontSize: 9 }} dir="ltr">{ocrPct}%</span> : <SearchIcon size={13} />}
                  </button>
                  <button className="iconbtn" title={t('download')} onClick={() => download(it)}><DownloadIcon size={13} /></button>
                  <button className="iconbtn" title={t('delete')} onClick={() => remove(it)}><TrashIcon size={13} /></button>
                </div>
                <div className="cap">{it.note || it.name || t('untitled')}</div>
                {it.ocr ? <div className="tr-line" title={it.ocr}>{it.ocr.replace(/\s+/g, ' ').slice(0, 80)}</div> : null}
              </div>
            ))}
          </div>
        )}
      </div>

      {annotating && urls[annotating.id] && (
        <Annotator
          src={urls[annotating.id]}
          onCancel={() => setAnnotating(null)}
          onSave={async (blob) => {
            const key = 'media-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
            await idbSet('blobs', key, blob)
            run('INSERT INTO media (kind, name, note, tags, mime, blob_key, size, duration, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
              ['image', (annotating.name || 'image') + (lang === 'ar' ? ' — مشروحة' : ' — annotated'), annotating.note, annotating.tags, 'image/png', key, blob.size, null, nowISO()])
            setAnnotating(null)
            load()
          }}
        />
      )}

      {editing && (
        <div className="lightbox" onClick={(e) => e.stopPropagation()}>
          <div className="stage" onClick={() => setEditing(null)}>
            {urls[editing.id] ? <img src={urls[editing.id]} alt={editing.name} /> : null}
          </div>
          <div className="meta">
            <div className="row">
              <b className="grow">{editing.name || t('untitled')}</b>
              <button className="iconbtn" onClick={() => setEditing(null)}><CloseIcon size={14} /></button>
            </div>
            <div className="small muted mono"><span dir="ltr">{formatBytes(editing.size)} · {fmtDate(editing.created_at)}</span></div>
            <div className="field">
              <label>{t('title')}</label>
              <input className="input" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
            </div>
            <div className="field">
              <label>{t('note')}</label>
              <textarea className="textarea" rows={5} value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} />
            </div>
            <div className="field">
              <label>{t('tags')}</label>
              <input className="input" value={draft.tags} onChange={(e) => setDraft({ ...draft, tags: e.target.value })} />
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              {parseTags(draft.tags).map((tg) => <span key={tg} className="chip tag"><TagIcon size={11} /> {tg}</span>)}
            </div>
            <div className="row" style={{ marginTop: 'auto' }}>
              <button className="btn primary grow" style={{ justifyContent: 'center' }} onClick={saveEdit}>{t('saveItem')}</button>
              <button className="iconbtn" title={lang === 'ar' ? 'تعليق' : 'Annotate'} onClick={() => { setAnnotating(editing); setEditing(null) }}><PenIcon size={15} /></button>
              <button className="iconbtn" title={t('download')} onClick={() => download(editing)}><DownloadIcon size={15} /></button>
              <button className="iconbtn" title={t('delete')} onClick={() => remove(editing)}><TrashIcon size={15} /></button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
