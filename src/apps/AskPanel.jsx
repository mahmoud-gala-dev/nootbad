import React from 'react'
import { useApp } from '../ctx.jsx'
import { all } from '../db.js'
import { retrieveScore } from '../text.js'
import { askAI, providerSummary } from '../ai.js'
import { SparkIcon, NotepadIcon, ImageIcon, LinkIcon, FilmIcon, MicIcon } from '../icons.jsx'

function candidates(query) {
  const out = []
  for (const n of all('SELECT * FROM notes')) {
    const s = retrieveScore(n.title + ' ' + n.body + ' ' + n.tags + ' ' + (n.folder || ''), query)
    if (s) out.push({ kind: 'note', id: n.id, app: 'notepad', title: n.title || 'ملاحظة', text: n.body || '', score: s, Icon: NotepadIcon })
  }
  for (const m of all('SELECT * FROM media')) {
    const blob = [m.name, m.note, m.tags, m.transcript, m.summary, m.ocr].filter(Boolean).join(' ')
    const s = retrieveScore(blob, query)
    if (s) out.push({
      kind: m.kind, id: m.id, app: m.kind === 'image' ? 'images' : m.kind === 'audio' ? 'audio' : 'screen',
      title: m.name || (m.kind === 'image' ? 'صورة' : 'تسجيل'),
      text: [m.note, m.transcript, m.summary, m.ocr].filter(Boolean).join(' '), score: s,
      Icon: m.kind === 'image' ? ImageIcon : m.kind === 'audio' ? MicIcon : FilmIcon,
    })
  }
  for (const l of all('SELECT * FROM links')) {
    const s = retrieveScore([l.title, l.url, l.note, l.tags, l.category, l.snapshot].filter(Boolean).join(' '), query)
    if (s) out.push({ kind: 'link', id: l.id, app: 'links', title: l.title || l.url, text: [l.note, l.snapshot].filter(Boolean).join(' '), score: s, Icon: LinkIcon })
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 6)
}

// A ready-made brief so the assistant can be tried before anything is written.
export const EXAMPLE_BRIEF = `مشروع: موقع لشركة مقاولات صغيرة (٦ صفحات) — عرض سعر لعميل في طنطا.
الميزانية اللي العميل قالها: ١٨ ألف جنيه. المدة المطلوبة: ٣ أسابيع.
المحتوى: نصوص وصور هييجوا من العميل، والأيقونة واللوجو مش موجودين.
المطلوب: صفحة مشاريع بصور، فورم تواصل، ولوحة تحكم بسيطة لتعديل المشاريع.
العميل عايز يدفع نص المبلغ في الأول ونص بعد التسليم، وعايز تعديلين مجانيين.`

export default function AskPanel({ question, demo = false }) {
  const { openItem, lang } = useApp()
  const ar = lang === 'ar'
  const [state, setState] = React.useState({ status: 'idle' })
  const prov = providerSummary()

  const ask = async () => {
    const q = (question || '').trim()
    if (!q) return
    const items = demo ? [{ kind: 'demo', id: 0, app: 'ask', title: 'مثال جاهز للتجربة', text: EXAMPLE_BRIEF, Icon: NotepadIcon }] : candidates(q)
    if (!prov) { setState({ status: 'noprovider', items }); return }
    if (!items.length) { setState({ status: 'noitems' }); return }
    setState({ status: 'loading', items })
    const ctx = items.map((it, i) => '[' + (i + 1) + '] (' + it.kind + ') ' + it.title + '\n' + (it.text || '').slice(0, 900)).join('\n\n')
    const prompt = 'جاوب على السؤال ده بالاعتماد على المحتوى اللي عندي تحت بس. لو مش موجود فيه، قول إنه مش موجود عندي.\n' +
      'اذكر رقم المصدر بين قوسين بعد كل معلومة، زي [1] أو [2]. خلي الإجابة قصيرة ومباشرة.\n\n' +
      'السؤال: ' + q + '\n\nالمحتوى:\n' + ctx
    const out = await askAI(prompt, { maxTokens: 600, system: 'انت مساعد بيجاوب من محتوى المستخدم بس، بالعربي.' })
    if (out.ok) setState({ status: 'ok', answer: out.text, items, provider: out.provider, ms: out.ms })
    else setState({ status: 'error', error: out.error, items })
  }

  React.useEffect(() => { if (question && question.trim()) ask() }, [question, demo])

  if (!question || !question.trim()) return null

  return (
    <div className="ask-card">
      <div className="row">
        <span className="icon-glyph g-ai" style={{ width: 26, height: 26, borderRadius: 8 }}><SparkIcon size={14} /></span>
        <b className="grow">{ar ? 'إجابة نوتباد' : 'Nootbad answer'}</b>
        {state.status === 'loading' && <span className="small muted">{ar ? 'بيدور ويجاوب…' : 'thinking…'}</span>}
        {state.status === 'ok' && <span className="small muted" dir="ltr">{state.provider} · {state.ms}ms</span>}
      </div>
      {state.status === 'noprovider' && (
        <div className="small muted">{ar ? 'مفيش مزوّد مفعّل في "مفاتيح الذكاء". دي نتايج البحث العادية تحت.' : 'No active provider in AI Console. Plain results below.'}</div>
      )}
      {state.status === 'noitems' && (
        <div className="small muted">{ar ? 'مفيش حاجة عندك فيها الكلام ده، فمفيش إجابة.' : 'Nothing in your items matches.'}</div>
      )}
      {state.status === 'error' && (
        <div className="small" style={{ color: '#ef4444' }}>{ar ? 'الإجابة فشلت: ' : 'failed: '}{state.error}</div>
      )}
      {state.status === 'ok' && <div className="ask-answer">{state.answer}</div>}
      {demo && state.status !== 'ok' && (
        <div className="small muted">{ar ? 'ده مثال جاهز — المساعد بيقرأه ويجاوب، من غير ما تكتب حاجة.' : 'This is a ready example the assistant reads for you.'}</div>
      )}
      {state.items && state.items.length > 0 && (
        <div style={{ display: 'grid', gap: 5, marginTop: 6 }}>
          <span className="small muted">{ar ? 'المصادر من عندك' : 'Your sources'}</span>
          {state.items.map((it, i) => (
            <button key={it.kind + it.id} className="result-row" onClick={() => openItem(it.app, it)}>
              <span className="iconbtn" style={{ border: 0 }}><it.Icon size={14} /></span>
              <span className="grow" style={{ minWidth: 0 }}>
                <div className="res-title">[{i + 1}] {it.title}</div>
              </span>
              <span className="small muted">{it.kind}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
