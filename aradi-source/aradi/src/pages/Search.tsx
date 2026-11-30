import { useMemo } from 'react'
import { searchAll } from '../lib/search'
import { useStore } from '../state'
import { Section } from '../ui'

/** Results of the search box that sits in the top bar on every page. */
export default function Search({ query }: { query: string }) {
  const { db } = useStore()
  const groups = useMemo(() => searchAll(db, query), [db, query])
  const total = groups.reduce((n, g) => n + g.total, 0)
  return <>
    <div className="pagehead"><h1>🔎 نتائج البحث</h1>{query && <span className="pill">{total} نتيجة لـ «{query}»</span>}</div>
    {!query.trim() && <p className="muted">اكتب في خانة البحث أعلى الصفحة: اسماً، رقم حوض أو قطعة (مثل 11/23)، رقم كتاب أو اعتراض، بلدة، أو أي كلمة وردت في كتاب.</p>}
    {query.trim() && !total && <p className="muted">لا شيء يطابق «{query}» في الأشخاص أو القطع أو الأرشيف أو الحجوزات أو الأحواض أو التقارير.</p>}
    {groups.map(g => <Section key={g.key} title={`${g.icon} ${g.label} (${g.total})`} note={g.total > g.items.length ? `تظهر أول ${g.items.length}؛ أضف كلمة لتضييق البحث.` : undefined}>
      <ul className="rows">{g.items.map((r, i) => <li key={i}><a className="srow found" href={r.href}>
        <span className="rmain"><b>{r.title}</b>{r.sub && <small>{r.sub}</small>}</span>
        {r.flag && <span className={'pill ' + (r.flag === 'رُفع' ? 'replied' : 'late')}>{r.flag === 'رُفع' ? r.flag : `⛔ ${r.flag}`}</span>}
      </a></li>)}</ul>
    </Section>)}
  </>
}
