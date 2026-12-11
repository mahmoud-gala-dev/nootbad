import React from 'react'
import { useApp } from '../ctx.jsx'
import { SearchIcon, NotepadIcon, ImageIcon, LinkIcon, FilmIcon, MicIcon, SparkIcon, CalcIcon, ClockIcon, WrenchIcon, GridIcon, CopyIcon, ArrowUpIcon } from '../icons.jsx'
import { runSearch, groupResults, scopeOptions, labelForKind } from '../search/index.js'
import AskPanel from './AskPanel.jsx'

const ICONS = { NotepadIcon, ImageIcon, LinkIcon, FilmIcon, MicIcon, SparkIcon, CalcIcon, ClockIcon, WrenchIcon, GridIcon, CopyIcon, ArrowUpIcon }

export default function Search() {
  const { t, openItem, lang } = useApp()
  const [q, setQ] = React.useState('')
  const [scope, setScope] = React.useState('all')
  const [sel, setSel] = React.useState(0)
  const [askMode, setAskMode] = React.useState(false)
  const [asked, setAsked] = React.useState('')
  const listRef = React.useRef(null)

  const results = React.useMemo(() => runSearch(q, { scope, lang, t }), [q, scope, t, lang])
  const groups = React.useMemo(() => groupResults(results), [results])
  const flat = React.useMemo(() => groups.flatMap(([, list]) => list), [groups])
  const scopes = React.useMemo(() => scopeOptions(lang), [lang])

  React.useEffect(() => { setSel(0) }, [q, scope])
  React.useEffect(() => {
    const el = listRef.current && listRef.current.querySelector('.result-row.sel')
    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' })
  }, [sel])

  const open = (r) => r && openItem(r.app, r)

  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel((i) => Math.min(flat.length - 1, i + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((i) => Math.max(0, i - 1)) }
    else if (e.key === 'Enter') {
      e.preventDefault()
      if (askMode) setAsked(q.trim())
      else open(flat[sel])
    }
    else if (e.key === 'Escape') { if (q) { e.stopPropagation(); setQ('') } }
  }

  let idx = -1

  return (
    <div className="pane grow">
      <div className="pad" style={{ borderBottom: '1px solid var(--border)', display: 'grid', gap: 8 }}>
        <div style={{ position: 'relative' }}>
          <span style={{ position: 'absolute', insetInlineStart: 11, top: 11, color: 'var(--muted)' }}><SearchIcon size={17} /></span>
          <input autoFocus className="input search-input" style={{ paddingInlineStart: 34, fontSize: 15, padding: '11px 14px' }}
            data-test="search-input"
            placeholder={lang === 'ar' ? 'ابحث في كل أداة: الملاحظات والتسجيلات والروابط والصور والحافظة…' : 'Search every tool: notes, recordings, links, images, clipboard…'}
            value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} />
        </div>
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
          {scopes.map((s) => (
            <button key={s.id} className={'chip' + (scope === s.id ? '' : ' tag')} style={{ border: 0, cursor: 'pointer', opacity: scope === s.id ? 1 : .65 }}
              onClick={() => setScope(s.id)}>{s.label}</button>
          ))}
          <button className={'chip' + (askMode ? '' : ' tag')} style={{ border: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5 }}
            onClick={() => { setAskMode(!askMode); setAsked('') }} title={lang === 'ar' ? 'اسأل نوتباد' : 'Ask Nootbad'}>
            <SparkIcon size={12} /> {lang === 'ar' ? 'اسأل نوتباد' : 'Ask'}
          </button>
          <span className="grow" />
          <span className="search-hint">{lang === 'ar' ? '↑↓ تنقل · Enter يفتح' : '↑↓ move · Enter opens'}</span>
          <span className="small muted">{results.length} {t('items')}</span>
        </div>
      </div>

      <div className="grow scroll pad" ref={listRef}>
        {askMode && <AskPanel question={asked} />}
        {askMode && <div className="small muted" style={{ margin: '6px 0 10px' }}>{lang === 'ar' ? 'ولسه دي نتايج البحث العادية:' : 'Plain search results:'}</div>}
        {!q.trim() && (
          <div className="empty">
            <SearchIcon size={30} />
            <span>{lang === 'ar' ? 'اكتب كلمة وهتلاقيها في كل الأدوات' : 'Type a word to search every tool'}</span>
            <span className="small">{lang === 'ar' ? 'Ctrl+K يفتح البحث من أي مكان' : 'Ctrl+K opens search anywhere'}</span>
          </div>
        )}
        {q.trim() && results.length === 0 && <div className="empty"><SearchIcon size={26} /><span>{lang === 'ar' ? 'مفيش نتائج' : 'No results'}</span></div>}
        {groups.map(([kind, list]) => {
          const Icon = ICONS[(list[0] && list[0].icon) || 'SearchIcon'] || SearchIcon
          return (
            <div key={kind} style={{ marginBottom: 14 }}>
              <div className="small muted" style={{ marginBottom: 6 }}>{labelForKind(kind, lang)} ({list.length})</div>
              <div style={{ display: 'grid', gap: 6 }}>
                {list.map((r) => {
                  idx += 1
                  const i = idx
                  return (
                    <button key={kind + '-' + r.id} className={'result-row' + (sel === i ? ' sel' : '')}
                      onMouseEnter={() => setSel(i)} onClick={() => open(r)}>
                      <span className="iconbtn" style={{ border: 0 }}><Icon size={15} /></span>
                      <span className="grow" style={{ minWidth: 0 }}>
                        <div className="res-title">{r.title}</div>
                        <div className="res-sub">{r.sub}</div>
                      </span>
                      <span className="small muted mono" dir="ltr">{r.meta}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
