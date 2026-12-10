import { useState, type CSSProperties } from 'react'
import { go } from '../lib/router'
import { useData, useFlag, useIdList } from '../lib/store'
import { FORMS, type Product } from '../lib/types'
import { Organ } from '../organs'
import { Latin } from '../ui'

export function SearchBox({ initial = '', onChange, autoFocus, suggest }: { initial?: string; onChange?: (q: string) => void; autoFocus?: boolean; suggest?: boolean }) {
  const [q, setQ] = useState(initial)
  const { search, ing } = useData()
  const hits = suggest ? search(q) : []
  return (
    <div className="search-wrap">
    <form className="search" role="search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) go(`/search?q=${encodeURIComponent(q.trim())}`) }}>
      <label className="sr" htmlFor="q">ابحث عن دواء</label>
      <input id="q" type="search" inputMode="search" enterKeyHint="search" autoComplete="off" autoFocus={autoFocus}
        placeholder="اسم الدواء أو المادة الفعالة" value={q}
        onChange={(e) => { setQ(e.target.value); onChange?.(e.target.value) }} />
      <button type="submit">ابحث</button>
    </form>
    {suggest && q.trim().length >= 2 && (
      <ul className="suggestions" aria-label="اقتراحات">
        {hits.slice(0, 5).map((p) => (
          <li key={p.id}>
            <a href={`#/drug/${encodeURIComponent(p.id)}`}>
              <span><strong><Latin>{p.en}</Latin></strong> {p.ar}</span>
              <small>{p.ingredientIds.map((id) => ing.get(id)?.ar).join(' + ')} — <Latin>{p.strength}</Latin> {FORMS[p.form]}</small>
            </a>
          </li>
        ))}
        {hits.length === 0 && <li className="none">لا يوجد دواء بهذا الاسم. جرّب المادة الفعالة.</li>}
        {hits.length > 5 && <li><a className="all" href={`#/search?q=${encodeURIComponent(q.trim())}`}>اعرض كل النتائج ({hits.length})</a></li>}
      </ul>
    )}
    </div>
  )
}

export function Home() {
  const { categories, products, ingredients, prod } = useData()
  const [pharmacist] = useFlag('pharmacist')
  const recent = useIdList('recent').ids.map((id) => prod.get(id)).filter((p): p is Product => !!p).slice(0, 8)
  const count = (catId: string) => ingredients.filter((i) => i.category === catId).length
  return (
    <>
      <section className="hero">
        <div className="pills" aria-hidden="true"><i /><i /><i /></div>
        <div className="wrap">
          <h1>أي دواء تبحث عنه؟</h1>
          <p className="hero-sub">اكتب الاسم كما تعرفه، بالعربية أو الإنجليزية، وستجد مادته الفعالة وبدائله.</p>
          <SearchBox suggest />
          <p className="tries">
            جرّب:
            {['أكامول', 'Augmentin', 'أوميبرازول', 'Trufen'].map((t) => (
              <a key={t} href={`#/search?q=${encodeURIComponent(t)}`}>{/[a-z]/i.test(t) ? <Latin>{t}</Latin> : t}</a>
            ))}
          </p>
        </div>
      </section>

      <div className="wrap page">
        <a className="symptom-door" href="#/symptoms">
          <span>
            <strong>بماذا تشعر؟</strong>
            <span>ابدأ من العَرَض: ما يناسبه بدون وصفة، ومتى يجب أن تراجع الطبيب.</span>
          </span>
          <span className="door-go" aria-hidden="true">‹</span>
        </a>

        {recent.length > 0 && (
          <>
            <h2>شاهدتَها مؤخراً</h2>
            <p className="chips scroll">
              {recent.map((p) => <a key={p.id} href={`#/drug/${encodeURIComponent(p.id)}`}><Latin>{p.en}</Latin> <small><Latin>{p.strength}</Latin></small></a>)}
            </p>
          </>
        )}

        <a className="symptom-door ai-door" href="#/assistant">
          <span>
            <strong>حلّل أعراضك بالذكاء الاصطناعي</strong>
            <span>اكتب ما تشعر به بكلماتك، ويقترح المساعد احتمالات تناقشها مع الطبيب.</span>
          </span>
          <span className="door-go" aria-hidden="true">‹</span>
        </a>

        {pharmacist && (
          <a className="symptom-door manage" href="#/shop">
            <span><strong>إدارة الصيدلية</strong><span>البيع بالباركود، المخزون، المشتريات والحسابات.</span></span>
            <span className="door-go" aria-hidden="true">‹</span>
          </a>
        )}

        <h2>تصفّح حسب التصنيف</h2>
        <ul className="shelf">
          {categories.map((c) => (
            <li key={c.id}>
              <a className="box-tile" style={{ '--band': c.color } as CSSProperties} href={`#/cat/${c.id}`}>
                <span className="tile-icon"><Organ category={c.id} size={38} /></span>
                <strong>{c.ar}</strong>
                <small>{count(c.id)} مادة فعالة</small>
              </a>
            </li>
          ))}
        </ul>
        <p className="tally">في الدليل الآن {products.length} دواء و{ingredients.length} مادة فعالة، ويزداد مع كل مراجعة.</p>
      </div>
    </>
  )
}
