import React from 'react'
import { GRADIENTS, SOLIDS, toggleHidden, resetPositions, isHidden } from './desk.js'
import { CloseIcon, CheckIcon, ImageIcon, GridIcon, TrashIcon } from './icons.jsx'
import ExternalGlyph from './ExternalGlyph.jsx'

// One panel for the desktop itself: background, which apps show, and the
// icon layout. Everything it changes is saved by the caller.
export default function DesktopPanel({ lang, apps, layout, onChangeLayout, wallpaper, onChangeWallpaper, onPickImage, onClose, externals = [], onAddExternal, onRemoveExternal }) {
  const ar = lang === 'ar'
  const hiddenCount = layout.hidden.length
  const [busy, setBusy] = React.useState(false)
  const [link, setLink] = React.useState('')
  const [linkName, setLinkName] = React.useState('')
  const [linkMsg, setLinkMsg] = React.useState('')

  const add = () => {
    if (!onAddExternal) return
    const res = onAddExternal(link, linkName)
    if (res && res.ok) { setLink(''); setLinkName(''); setLinkMsg('ok') }
    else setLinkMsg((res && res.error) || 'الرابط مش صحيح')
  }

  const pick = (file) => {
    if (!file) return
    setBusy(true)
    Promise.resolve(onPickImage(file)).finally(() => setBusy(false))
  }

  return (
    <div className="help-overlay" onClick={onClose}>
      <div className="help-card desk-panel" onClick={(e) => e.stopPropagation()}>
        <div className="row" style={{ marginBottom: 12 }}>
          <b className="grow">{ar ? 'سطح المكتب' : 'Desktop'}</b>
          <button className="iconbtn" onClick={onClose}><CloseIcon size={14} /></button>
        </div>

        <div className="desk-sec">
          <h4>{ar ? 'الخلفية' : 'Background'}</h4>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button className={'bg-swatch' + (!wallpaper ? ' on' : '')} title={ar ? 'الافتراضي' : 'Default'}
              style={{ background: 'linear-gradient(160deg,#0b1224,#1b2a4a 45%,#2b1f4a)' }}
              onClick={() => onChangeWallpaper(null)} />
            {Object.entries(GRADIENTS).map(([k, v]) => (
              <button key={k} className={'bg-swatch' + (wallpaper && wallpaper.kind === 'gradient' && wallpaper.value === k ? ' on' : '')}
                style={{ background: v }} onClick={() => onChangeWallpaper({ kind: 'gradient', value: k })} />
            ))}
          </div>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
            {SOLIDS.map((c) => (
              <button key={c} className={'bg-swatch' + (wallpaper && wallpaper.kind === 'color' && wallpaper.value === c ? ' on' : '')}
                style={{ background: c }} onClick={() => onChangeWallpaper({ kind: 'color', value: c })} />
            ))}
          </div>
          <div className="row" style={{ gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
            <label className="btn sm" style={{ cursor: 'pointer' }}>
              <ImageIcon size={13} /> {busy ? (ar ? 'بيتحفظ…' : 'saving…') : (ar ? 'صورة من الجهاز' : 'image from device')}
              <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => pick(e.target.files && e.target.files[0])} />
            </label>
            {wallpaper && (
              <button className="btn sm ghost" onClick={() => onChangeWallpaper(null)}><TrashIcon size={12} /> {ar ? 'امسح الخلفية' : 'clear'}</button>
            )}
            {wallpaper && wallpaper.kind === 'image' && <span className="small muted">{ar ? 'الصورة متخزنة عندك في التطبيق بس' : 'stored in the app only'}</span>}
          </div>
        </div>

        <div className="desk-sec">
          <h4>{ar ? 'الأيقونات' : 'Icons'}</h4>
          <div className="small muted" style={{ lineHeight: 1.8 }}>
            {ar
              ? 'اسحب أي أيقونة وارميها في أي مكان على سطح المكتب. "رتّب تلقائي" بيرجّعها مجموعات من تاني. على الموبايل الأيقونات بترجع شبكة تلقائيًا.'
              : 'Drag any icon anywhere on the desk. "Auto arrange" puts them back in groups. On a phone they always fall back to the grid.'}
          </div>
          <div className="row" style={{ gap: 6, marginTop: 8 }}>
            <button className="btn sm" onClick={() => onChangeLayout(resetPositions(layout))}><GridIcon size={13} /> {ar ? 'رتّب تلقائي' : 'auto arrange'}</button>
            <span className="small muted">{Object.keys(layout.pos).length} {ar ? 'أيقونة في مكان مخصص' : 'placed by hand'}</span>
          </div>
        </div>

        <div className="desk-sec">
          <h4>{ar ? 'أضف برنامج برابط' : 'Add an app by link'}</h4>
          <div className="small muted" style={{ lineHeight: 1.8, marginBottom: 6 }}>
            {ar ? 'أي موقع، زي يوتيوب. الأيقونة بتتجاب من الموقع نفسه، ولو مش متاحة بيتعمل حرف بلون ثابت.' : 'Any site. The icon comes from the site, with a letter tile as fallback.'}
          </div>
          <div className="row" style={{ gap: 6 }}>
            <input className="input" data-test="ext-url" dir="ltr" style={{ fontSize: 12 }} value={link}
              onChange={(e) => { setLink(e.target.value); setLinkMsg('') }}
              onKeyDown={(e) => { if (e.key === 'Enter') add() }}
              placeholder="https://www.youtube.com" />
            <input className="input" data-test="ext-name" style={{ width: 110, fontSize: 12 }} value={linkName}
              onChange={(e) => setLinkName(e.target.value)} placeholder={ar ? 'الاسم' : 'name'} />
            <button className="btn sm primary" data-test="ext-add" onClick={add}>{ar ? 'ضيف' : 'add'}</button>
          </div>
          {linkMsg && <div className="small" style={{ color: linkMsg === 'ok' ? 'var(--ok)' : '#ef4444', marginTop: 4 }}>{linkMsg === 'ok' ? (ar ? 'اتضاف على سطح المكتب' : 'added') : linkMsg}</div>}
          {externals.length > 0 && (
            <div style={{ marginTop: 8, display: 'grid', gap: 4 }}>
              {externals.map((row) => (
                <div key={row.id} className="row" style={{ gap: 6, fontSize: 12 }}>
                  <span className="grow" style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.title}</span>
                  <span className="small muted" dir="ltr" style={{ maxWidth: 150, overflow: 'hidden', textOverflow: 'ellipsis' }}>{row.url.replace(/^https?:\/\//, '')}</span>
                  <button className="btn sm ghost" onClick={() => onRemoveExternal && onRemoveExternal(row.id)}>{ar ? 'امسح' : 'remove'}</button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="desk-sec">
          <h4>{ar ? 'البرامج' : 'Apps'} {hiddenCount > 0 && <span className="small muted">({hiddenCount} {ar ? 'مخفي' : 'hidden'})</span>}</h4>
          <div className="small muted" style={{ marginBottom: 6 }}>
            {ar ? 'المخفي بيختفي من سطح المكتب بس، ويفضل موجود في زرار "ابدأ" وفي البحث.' : 'Hidden apps leave the desktop only; they stay in Start and in search.'}
          </div>
          <div className="desk-apps">
            {apps.map((a) => {
              const hidden = isHidden(layout, a.id)
              return (
                <div key={a.id} className="desk-app-row">
                  {a.external
                    ? <ExternalGlyph app={a} size={13} />
                    : <span className={'icon-glyph ' + a.grad} style={{ width: 24, height: 24, borderRadius: 7, opacity: hidden ? .45 : 1 }}><a.Icon size={13} /></span>}
                  <span className="grow" style={{ fontSize: 13, opacity: hidden ? .6 : 1 }}>{a.label}</span>
                  <button className={'btn sm' + (hidden ? ' ghost' : '')} onClick={() => onChangeLayout(toggleHidden(layout, a.id))}>
                    {hidden ? (ar ? 'إظهار' : 'show') : (ar ? 'إخفاء' : 'hide')}
                  </button>
                </div>
              )
            })}
          </div>
        </div>

        <div className="row" style={{ marginTop: 10 }}>
          <span className="small muted grow">{ar ? 'كل ده بيتحفظ في التطبيق وبيتضمن في النسخة الاحتياطية (ما عدا صورة الخلفية).' : 'Saved in the app; backups include it except the wallpaper image.'}</span>
          <button className="btn primary sm" onClick={onClose}><CheckIcon size={13} /> {ar ? 'تم' : 'done'}</button>
        </div>
      </div>
    </div>
  )
}
