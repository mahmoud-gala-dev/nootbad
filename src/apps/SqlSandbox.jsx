import React from 'react'
import initSqlJs from 'sql.js'
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url'
import { useApp } from '../ctx.jsx'
import { all, run, nowISO } from '../db.js'
import { SAMPLE_SEED, splitStatements, tablesFromExec, csvFromRows, describeError, formatCell } from '../sqlbox.js'
import { PlayIcon, DownloadIcon, PlusIcon, TrashIcon, RefreshIcon } from '../icons.jsx'

const EXAMPLES = [
  ['select * from customers', 'كل العملاء'],
  ['select c.name, count(o.id) as orders, sum(o.total) as total\nfrom customers c\nleft join orders o on o.customer_id = c.id\ngroup by c.id\norder by total desc', 'join + group by'],
  ['select status, count(*) as n, round(avg(total), 1) as avg_total\nfrom orders\ngroup by status', 'متوسط الطلب لكل حالة'],
]

export default function SqlSandbox() {
  const { lang } = useApp()
  const ar = lang === 'ar'
  const dbRef = React.useRef(null)
  const [ready, setReady] = React.useState(false)
  const [sql, setSql] = React.useState(EXAMPLES[0][0])
  const [tables, setTables] = React.useState([])
  const [error, setError] = React.useState('')
  const [ms, setMs] = React.useState(0)
  const [saved, setSaved] = React.useState([])
  const [snipName, setSnipName] = React.useState('')

  const schema = React.useCallback(() => {
    const db = dbRef.current
    if (!db) return
    const res = db.exec("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
    setTables(res.length ? res[0].values.map((v) => v[0]) : [])
  }, [])

  const boot = React.useCallback(async () => {
    const SQL = await initSqlJs({ locateFile: () => wasmUrl })
    const db = new SQL.Database()
    db.run(SAMPLE_SEED)
    dbRef.current = db
    setReady(true)
    setError('')
    schema()
  }, [schema])

  React.useEffect(() => { boot().catch((e) => setError(String(e.message || e))) }, [boot])
  React.useEffect(() => { setSaved(all('SELECT * FROM sql_snippets ORDER BY id DESC')) }, [])

  const execute = () => {
    const db = dbRef.current
    if (!db) return
    setError('')
    const started = performance.now()
    try {
      const statements = splitStatements(sql)
      const results = []
      for (const st of statements) {
        const res = db.exec(st)
        if (res && res.length) results.push(...res)
      }
      setMs(Math.round(performance.now() - started))
      setResults(tablesFromExec(results))
      schema()
    } catch (e) {
      setMs(Math.round(performance.now() - started))
      setResults([])
      setError(describeError(e, lang))
    }
  }

  const [results, setResults] = React.useState([])

  const onKey = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); execute() }
  }

  const saveSnippet = () => {
    const name = snipName.trim() || (ar ? 'استعلام بدون اسم' : 'untitled query')
    run('INSERT INTO sql_snippets (name, sql, created_at) VALUES (?,?,?)', [name, sql, nowISO()])
    setSnipName('')
    setSaved(all('SELECT * FROM sql_snippets ORDER BY id DESC'))
  }

  const download = (table) => {
    const csv = csvFromRows(table.columns, table.values)
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    a.download = 'sandbox-result-' + Date.now() + '.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 4000)
  }

  return (
    <div className="pane grow" style={{ display: 'grid', gridTemplateColumns: 'minmax(180px, 210px) 1fr', minHeight: 0 }}>
      <div className="pad" style={{ borderInlineEnd: '1px solid var(--border)', display: 'grid', alignContent: 'start', gap: 8, overflow: 'auto' }}>
        <b className="small">{ar ? 'الجداول' : 'tables'}</b>
        {tables.map((t) => (
          <button key={t} className="btn sm ghost" style={{ justifyContent: 'flex-start' }} onClick={() => setSql('select * from ' + t + ' limit 50')}>{t}</button>
        ))}
        <button className="btn sm" onClick={() => boot()}><RefreshIcon size={12} /> {ar ? 'ابدأ من جديد' : 'reset db'}</button>
        <b className="small" style={{ marginTop: 6 }}>{ar ? 'أمثلة' : 'examples'}</b>
        {EXAMPLES.map(([q, label]) => (
          <button key={label} className="btn sm ghost" style={{ justifyContent: 'flex-start' }} onClick={() => setSql(q)}>{label}</button>
        ))}
        {saved.length > 0 && <b className="small" style={{ marginTop: 6 }}>{ar ? 'محفوظ' : 'saved'}</b>}
        {saved.map((s) => (
          <div key={s.id} className="row" style={{ gap: 4 }}>
            <button className="btn sm ghost grow" style={{ justifyContent: 'flex-start', minWidth: 0 }} onClick={() => setSql(s.sql)}>{s.name}</button>
            <button className="iconbtn" aria-label={ar ? 'احذف' : 'delete'} onClick={() => { run('DELETE FROM sql_snippets WHERE id = ?', [s.id]); setSaved(all('SELECT * FROM sql_snippets ORDER BY id DESC')) }}><TrashIcon size={12} /></button>
          </div>
        ))}
      </div>

      <div className="grow scroll pad" style={{ display: 'grid', gap: 8, alignContent: 'start' }}>
        <div className="small muted">{ar ? 'قاعدة مؤقتة في الصفحة — كل حاجة بترجع لأصلها لما تقفل الأداة، ومفيش أي بيانات عميل.' : 'A throwaway database in the page. Nothing here touches your data.'}</div>
        <textarea className="textarea mono" dir="ltr" rows={7} data-test="sql-input" style={{ fontSize: 13 }}
          value={sql} onChange={(e) => setSql(e.target.value)} onKeyDown={onKey} placeholder="select * from customers;" />
        <div className="row" style={{ gap: 6 }}>
          <button className="btn primary sm" data-test="sql-run" onClick={execute} disabled={!ready}><PlayIcon size={12} /> {ar ? 'شغّل' : 'run'} (Ctrl+Enter)</button>
          <input className="input" style={{ width: 170 }} value={snipName} onChange={(e) => setSnipName(e.target.value)} placeholder={ar ? 'اسم الحفظ' : 'save as'} aria-label={ar ? 'اسم الحفظ' : 'save as'} />
          <button className="btn sm" onClick={saveSnippet}><PlusIcon size={12} /> {ar ? 'احفظ الاستعلام' : 'save query'}</button>
          <span className="grow" />
          {ms > 0 && <span className="small muted mono" dir="ltr">{ms} ms</span>}
        </div>

        {error && <div className="card mono" dir="auto" style={{ borderColor: 'rgba(248,113,113,.5)', color: '#fca5a5', fontSize: 12.5 }} data-test="sql-error">{error}</div>}

        {results.map((table) => (
          <div key={table.index} className="card" style={{ display: 'grid', gap: 6, minWidth: 0 }}>
            <div className="row" style={{ gap: 6 }}>
              <span className="small muted">{table.rows} {ar ? 'صف' : 'rows'}</span>
              <span className="grow" />
              <button className="btn sm" onClick={() => download(table)}><DownloadIcon size={12} /> CSV</button>
            </div>
            <div style={{ overflow: 'auto', maxHeight: 320 }}>
              <table className="mono" dir="ltr" style={{ borderCollapse: 'collapse', fontSize: 12, width: '100%' }}>
                <thead>
                  <tr>{table.columns.map((c) => <th key={c} style={{ textAlign: 'start', padding: '4px 8px', borderBottom: '1px solid var(--border)' }}>{c}</th>)}</tr>
                </thead>
                <tbody>
                  {table.values.slice(0, 200).map((row, i) => (
                    <tr key={i}>{row.map((v, j) => <td key={j} style={{ padding: '3px 8px', borderBottom: '1px solid rgba(255,255,255,.05)' }}>{formatCell(v)}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
            {table.rows > 200 && <span className="small muted">{ar ? 'معروض أول ٢٠٠ صف — حمّل CSV للباقي' : 'showing the first 200 rows — export CSV for the rest'}</span>}
          </div>
        ))}
      </div>
    </div>
  )
}
