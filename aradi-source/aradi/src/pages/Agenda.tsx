import { BUCKET, KIND_ICON, agenda, bucketOf, docTitle, sourceLabel, today, type Bucket } from '../lib/archive'
import { useStore } from '../state'

const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']
export const dayName = (iso: string) => DAYS[new Date(iso + 'T00:00:00').getDay()]

/** Reply deadlines and hearings together, by how soon they fall. */
export default function Agenda() {
  const { db } = useStore()
  const now = today(), items = agenda(db, now)
  const groups = (['late', 'today', 'week', 'later'] as Bucket[]).map(b => ({ b, list: items.filter(i => bucketOf(i.date, now) === b) })).filter(g => g.list.length)
  return <>
    <div className="pagehead"><h1>📅 المواعيد</h1><span className="muted">مواعيد الرد على الكتب غير المُجاب عنها، والجلسات القادمة</span></div>
    {!items.length && <div className="card empty"><p>لا مواعيد مفتوحة. 👌</p></div>}
    {groups.map(({ b, list }) => <section key={b} className={'card agenda ' + b}>
      <header><h2>{BUCKET[b]}</h2><span className="tag">{list.length}</span></header>
      <ul className="rows">{list.map((i, k) => <li key={k}><a href={'#/doc/' + i.doc.id}>
        <span className="datebox"><b>{i.date.slice(8)}</b><small>{i.date.slice(5, 7)}/{i.date.slice(0, 4)}</small></span>
        <span className="rmain"><b>{i.what === 'reply' ? 'آخر موعد للرد على' : 'جلسة'} {docTitle(i.doc)}</b><small>{dayName(i.date)} — {sourceLabel(i.doc)}{i.doc.subject ? ` — ${i.doc.subject}` : ''}</small></span>
        <span className="ricon" aria-hidden>{i.what === 'reply' ? '✍️' : KIND_ICON[i.doc.kind]}</span>
        <span className={'pill ' + (i.what === 'reply' ? (b === 'late' ? 'overdue' : b === 'later' ? 'pending' : 'soon') : 'pending')}>{i.what === 'reply' ? 'رد' : 'جلسة'}</span>
      </a></li>)}</ul>
    </section>)}
  </>
}
