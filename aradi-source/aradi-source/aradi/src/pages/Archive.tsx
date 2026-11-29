import { useState } from 'react'
import { blankDoc } from '../ingest'
import { KIND, KIND_ICON, KIND_ORDER, SOURCE, SOURCE_ORDER, STATUS, docTitle, docsCsv, dueText, sourceLabel, statusOf, today, type Status } from '../lib/archive'
import { normalize } from '../lib/extract'
import type { DocKind, DocSource } from '../lib/types'
import { go, useStore } from '../state'
import { download } from '../ui'
import Upload from './Upload'

type StatusFilter = '' | 'waiting' | 'hearings' | Status
const STATUS_FILTERS: [StatusFilter, string][] = [['', 'الكل'], ['waiting', 'بانتظار الرد'], ['overdue', 'متأخرة'], ['soon', 'تستحق قريباً'], ['replied', 'تم الرد'], ['hearings', 'لها جلسة قادمة']]

/** `preset` comes from the dashboard links: a status name or "source-<key>". */
export default function Archive({ preset = '' }: { preset?: string }) {
  const { db, update } = useStore()
  const now = today()
  const [status, setStatus] = useState<StatusFilter>(preset.startsWith('source-') ? '' : (preset as StatusFilter))
  const [source, setSource] = useState<DocSource | ''>(preset.startsWith('source-') ? (preset.slice(7) as DocSource) : '')
  const [kind, setKind] = useState<DocKind | ''>('')
  const [q, setQ] = useState('')
  const needle = normalize(q.trim())
  const shown = db.docs.filter(d => {
    const st = statusOf(d, now)
    if (status === 'waiting' ? !['overdue', 'soon', 'pending'].includes(st) : status === 'hearings' ? !(d.nextHearing && d.nextHearing >= now) : status && st !== status) return false
    if (source && d.source !== source) return false
    if (kind && d.kind !== kind) return false
    return !needle || normalize([docTitle(d), d.subject, d.parties, d.locality, d.blockNo, d.parcelNo, d.notes, d.text].join(' ')).includes(needle)
  }).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt) || b.serial - a.serial)
  const add = () => { const doc = blankDoc(db, { kind: kind || 'objection', source: source || 'settlement' }); update(d => { d.docs.push(doc) }); go('doc/' + doc.id) }

  return <>
    <div className="pagehead"><h1>أرشيف الكتب والاعتراضات</h1><div className="actions"><button className="btn" onClick={add}>＋ إدخال يدوي بلا ملف</button>{db.docs.length > 0 && <><a className="btn" href="#/register">🖨️ طباعة السجل</a><button className="btn" onClick={() => download(`incoming-register-${now}.csv`, docsCsv(db, now), 'text/csv;charset=utf-8')}>تصدير CSV</button></>}</div></div>
    <Upload compact />
    <div className="filters">
      <input className="search" type="search" placeholder="ابحث بالرقم أو الاسم أو الحوض أو أي كلمة في نص الكتاب" value={q} onChange={e => setQ(e.target.value)} />
      <div className="chips" role="group" aria-label="الحالة">{STATUS_FILTERS.map(([k, label]) => <button key={k} className={status === k ? 'on' : ''} aria-pressed={status === k} onClick={() => setStatus(k)}>{label}</button>)}</div>
      <div className="chips" role="group" aria-label="النوع"><button className={!kind ? 'on' : ''} aria-pressed={!kind} onClick={() => setKind('')}>كل الأنواع</button>{KIND_ORDER.map(k => <button key={k} className={kind === k ? 'on' : ''} aria-pressed={kind === k} onClick={() => setKind(k)}>{KIND_ICON[k]} {KIND[k]}</button>)}</div>
      <div className="chips" role="group" aria-label="الجهة"><button className={!source ? 'on' : ''} aria-pressed={!source} onClick={() => setSource('')}>كل الجهات</button>{SOURCE_ORDER.map(k => <button key={k} className={source === k ? 'on' : ''} aria-pressed={source === k} onClick={() => setSource(k)}>{SOURCE[k]}</button>)}</div>
    </div>
    {!db.docs.length && <p className="muted">الأرشيف فارغ. أدخِل أول كتاب من الأعلى.</p>}
    {db.docs.length > 0 && !shown.length && <p className="muted">لا كتب مطابقة لهذه التصفية.</p>}
    {SOURCE_ORDER.filter(k => shown.some(d => d.source === k)).map(k => <section key={k} className="card">
      <header><h2>🏛️ {SOURCE[k]}</h2><span className="tag">{shown.filter(d => d.source === k).length}</span></header>
      <ul className="rows">{shown.filter(d => d.source === k).map(d => { const st = statusOf(d, now); return <li key={d.id}><a href={'#/doc/' + d.id}>
        <span className="ricon" aria-hidden>{KIND_ICON[d.kind]}</span>
        <span className="rmain"><b>{docTitle(d)}</b><small>{[k === 'other' ? sourceLabel(d) : '', d.subject, d.locality, d.blockNo && `حوض ${d.blockNo}`, d.parcelNo && `قطعة ${d.parcelNo}`].filter(Boolean).join(' — ') || 'بلا تفاصيل'}</small></span>
        <span className="rside"><small>ورد {d.receivedAt}</small>{d.nextHearing && d.nextHearing >= now && <small>📅 جلسة {d.nextHearing}</small>}</span>
        <span className={'pill ' + st}>{st === 'replied' ? '✓ تم الرد' : st === 'none' ? STATUS.none : dueText(d, now)}</span>
      </a></li> })}</ul>
    </section>)}
  </>
}
